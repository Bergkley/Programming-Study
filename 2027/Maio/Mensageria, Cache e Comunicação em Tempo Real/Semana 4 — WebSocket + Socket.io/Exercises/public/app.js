const socket = io({ autoConnect: false });

const elementos = {
  entrada: document.querySelector("#entrada"),
  laboratorio: document.querySelector("#laboratorio"),
  formEntrada: document.querySelector("#form-entrada"),
  formMensagem: document.querySelector("#form-mensagem"),
  nome: document.querySelector("#nome"),
  sala: document.querySelector("#sala"),
  mensagem: document.querySelector("#mensagem"),
  mensagens: document.querySelector("#mensagens"),
  usuarios: document.querySelector("#usuarios"),
  erroEntrada: document.querySelector("#erro-entrada"),
  nomeSala: document.querySelector("#nome-sala"),
  usuarioAtual: document.querySelector("#usuario-atual"),
  socketId: document.querySelector("#socket-id"),
  transporte: document.querySelector("#transporte"),
  indicador: document.querySelector("#indicador"),
  textoEstado: document.querySelector("#texto-estado"),
  digitando: document.querySelector("#digitando"),
  desconectar: document.querySelector("#desconectar")
};

let dadosEntrada;
let temporizadorDigitacao;

function atualizarEstado(conectado) {
  elementos.indicador.classList.toggle("conectado", conectado);
  elementos.indicador.classList.toggle("desconectado", !conectado);
  elementos.textoEstado.textContent = conectado ? "Conectado" : "Desconectado";
}

function entrarNaSala() {
  socket.timeout(5000).emit("sala:entrar", dadosEntrada, (erro, resposta) => {
    if (erro) {
      elementos.erroEntrada.textContent = "O servidor não respondeu a tempo.";
      return;
    }

    if (!resposta.ok) {
      elementos.erroEntrada.textContent = resposta.erro;
      return;
    }

    elementos.erroEntrada.textContent = "";
    elementos.entrada.classList.add("oculto");
    elementos.laboratorio.classList.remove("oculto");
    elementos.nomeSala.textContent = resposta.sala;
    elementos.usuarioAtual.textContent = resposta.usuario;
    elementos.socketId.textContent = resposta.socketId;
    elementos.mensagem.focus();
  });
}

function adicionarMensagem(mensagem) {
  const item = document.createElement("li");
  item.className = `mensagem ${mensagem.tipo}`;

  const cabecalho = document.createElement("div");
  cabecalho.className = "cabecalho-mensagem";

  const autor = document.createElement("strong");
  autor.textContent = mensagem.usuario;

  const horario = document.createElement("time");
  horario.textContent = new Date(mensagem.enviadaEm).toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit"
  });

  const texto = document.createElement("p");
  texto.textContent = mensagem.texto;

  cabecalho.append(autor, horario);
  item.append(cabecalho, texto);
  elementos.mensagens.append(item);
  elementos.mensagens.scrollTop = elementos.mensagens.scrollHeight;
}

elementos.formEntrada.addEventListener("submit", (evento) => {
  evento.preventDefault();
  dadosEntrada = {
    usuario: elementos.nome.value,
    sala: elementos.sala.value
  };

  if (socket.connected) {
    entrarNaSala();
  } else {
    socket.connect();
  }
});

elementos.formMensagem.addEventListener("submit", (evento) => {
  evento.preventDefault();
  const texto = elementos.mensagem.value.trim();

  if (!texto) {
    return;
  }

  socket.timeout(5000).emit("mensagem:enviar", { texto }, (erro, resposta) => {
    if (erro) {
      elementos.digitando.textContent = "O servidor não confirmou a mensagem.";
      return;
    }

    if (!resposta.ok) {
      elementos.digitando.textContent = resposta.erro;
    }
  });

  elementos.mensagem.value = "";
  socket.emit("usuario:digitando", { ativo: false });
});

elementos.mensagem.addEventListener("input", () => {
  socket.emit("usuario:digitando", { ativo: true });
  clearTimeout(temporizadorDigitacao);
  temporizadorDigitacao = setTimeout(() => {
    socket.emit("usuario:digitando", { ativo: false });
  }, 800);
});

elementos.desconectar.addEventListener("click", () => {
  dadosEntrada = undefined;
  socket.disconnect();
  elementos.laboratorio.classList.add("oculto");
  elementos.entrada.classList.remove("oculto");
  elementos.mensagens.replaceChildren();
  elementos.usuarios.replaceChildren();
});

socket.on("connect", () => {
  atualizarEstado(true);
  elementos.socketId.textContent = socket.id;
  elementos.transporte.textContent = socket.io.engine.transport.name;

  socket.io.engine.once("upgrade", (transporte) => {
    elementos.transporte.textContent = transporte.name;
  });

  if (dadosEntrada) {
    entrarNaSala();
  }
});

socket.on("disconnect", () => {
  atualizarEstado(false);
  elementos.transporte.textContent = "—";
});

socket.on("connect_error", (erro) => {
  elementos.erroEntrada.textContent = `Falha na conexão: ${erro.message}`;
});

socket.on("conexao:pronta", (dados) => {
  elementos.socketId.textContent = dados.socketId;
  elementos.transporte.textContent = dados.transporte;
});

socket.on("mensagem:nova", (mensagem) => {
  adicionarMensagem(mensagem);
});

socket.on("sala:historico", ({ mensagens }) => {
  elementos.mensagens.replaceChildren();

  for (const mensagem of mensagens) {
    adicionarMensagem(mensagem);
  }
});

socket.on("sala:usuarios", ({ usuarios }) => {
  elementos.usuarios.replaceChildren();

  for (const usuario of usuarios) {
    const item = document.createElement("li");
    item.textContent = usuario;
    elementos.usuarios.append(item);
  }
});

socket.on("usuario:digitando", ({ usuario, ativo }) => {
  elementos.digitando.textContent = ativo ? `${usuario} está digitando...` : "";
});


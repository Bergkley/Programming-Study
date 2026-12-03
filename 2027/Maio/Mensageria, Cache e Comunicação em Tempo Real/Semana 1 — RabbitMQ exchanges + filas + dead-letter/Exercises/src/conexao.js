import amqp from "amqplib";

const URL_PADRAO = "amqp://estudante:estudante@localhost:5672";

export async function conectar() {
  const url = process.env.RABBITMQ_URL || URL_PADRAO;

  try {
    return await amqp.connect(url);
  } catch (error) {
    throw new Error(
      `Não foi possível conectar ao RabbitMQ em ${ocultarSenha(url)}. ` +
        "Execute primeiro: docker compose up -d",
      { cause: error },
    );
  }
}

function ocultarSenha(url) {
  return url.replace(/(:\/\/[^:]+:)[^@]+@/, "$1***@");
}

export function encerrarComSeguranca(connection, channel) {
  let encerrando = false;

  const encerrar = async () => {
    if (encerrando) return;
    encerrando = true;
    console.log("\nEncerrando consumidor...");
    await channel.close().catch(() => {});
    await connection.close().catch(() => {});
  };

  process.once("SIGINT", encerrar);
  process.once("SIGTERM", encerrar);
}

import { kafka, mensagemDeConexao, TOPICO_PEDIDOS } from "./kafka.js";

const admin = kafka.admin();

try {
  await admin.connect();
  const criado = await admin.createTopics({
    topics: [
      {
        topic: TOPICO_PEDIDOS,
        numPartitions: 3,
        replicationFactor: 1,
      },
    ],
  });

  console.log(criado ? "Tópico criado com sucesso." : "O tópico já existia.");
  console.log(`  tópico:     ${TOPICO_PEDIDOS}`);
  console.log("  partições:  3");
  console.log("  replicação: 1 (laboratório com um broker)");
} catch (error) {
  console.error(mensagemDeConexao(error));
  process.exitCode = 1;
} finally {
  await admin.disconnect().catch(() => {});
}

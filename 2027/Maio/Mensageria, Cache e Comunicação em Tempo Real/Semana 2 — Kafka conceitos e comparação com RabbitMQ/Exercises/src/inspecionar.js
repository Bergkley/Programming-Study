import {
  kafka,
  mensagemDeConexao,
  TOPICO_PEDIDOS,
} from "./kafka.js";

const admin = kafka.admin();

try {
  await admin.connect();

  const metadata = await admin.fetchTopicMetadata({ topics: [TOPICO_PEDIDOS] });
  const offsetsFinais = await admin.fetchTopicOffsets(TOPICO_PEDIDOS);
  const grupos = await admin.listGroups();
  // KafkaJS retorna { topics }, enquanto o cliente Confluent retorna o array diretamente.
  const topic = Array.isArray(metadata) ? metadata[0] : metadata.topics[0];

  console.log(`Tópico: ${TOPICO_PEDIDOS}`);
  for (const partition of topic.partitions) {
    const offset = offsetsFinais.find((item) => item.partition === partition.partitionId);
    const quantidade = BigInt(offset.high) - BigInt(offset.low);
    console.log(
      `  partição=${partition.partitionId} leader=${partition.leader} início=${offset.low} fim=${offset.high} registros=${quantidade}`,
    );
  }

  if (grupos.groups.length === 0) {
    console.log("Nenhum consumer group registrou offsets ainda.");
  } else {
    console.log("Consumer groups:");
    for (const group of grupos.groups) {
      console.log(`  ${group.groupId} (${group.protocolType || "sem consumers ativos"})`);
    }
  }
} catch (error) {
  console.error(mensagemDeConexao(error));
  process.exitCode = 1;
} finally {
  await admin.disconnect().catch(() => {});
}

import confluentKafka from "@confluentinc/kafka-javascript";

const { Kafka, logLevel } = confluentKafka.KafkaJS;

export const TOPICO_PEDIDOS = "pedidos.eventos";
export const GRUPO_PROCESSADORES = "processadores-pedidos";

const brokers = (process.env.KAFKA_BROKERS || "localhost:9092")
  .split(",")
  .map((broker) => broker.trim())
  .filter(Boolean);

export const kafka = new Kafka({
  kafkaJS: {
    clientId: "laboratorio-kafka",
    brokers,
    logLevel: logLevel.NOTHING,
    retry: {
      initialRetryTime: 300,
      maxRetryTime: 3_000,
      retries: 4,
    },
  },
});

export function mensagemDeConexao(error) {
  const detalhe = error?.message ? ` Detalhe: ${error.message}` : "";
  return (
    "Não foi possível acessar o Kafka em " +
    `${brokers.join(", ")}. Execute primeiro: docker compose up -d --wait.` +
    detalhe
  );
}

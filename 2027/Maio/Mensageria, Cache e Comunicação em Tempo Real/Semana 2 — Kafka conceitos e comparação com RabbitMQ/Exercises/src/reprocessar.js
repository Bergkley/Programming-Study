const groupId = process.argv[2] || `replay-pedidos-${Date.now()}`;

console.log(`Replay usando o novo consumer group "${groupId}".`);
console.log("Como esse grupo ainda não possui offsets, ele lerá o tópico desde o início.");

process.argv[2] = groupId;
await import("./consumir.js");

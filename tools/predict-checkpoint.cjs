// Classify one four-second window without loading the room's raw recordings.
const fs = require('node:fs');
const engine = require('../outputs/RoomScope-WiFi/fusion-model.js')();
const checkpoint = require('../models/roomscope-v7.json');

function classify(rows) {
  if (!Array.isArray(rows) || rows.length !== engine.windowSize || !rows.every(engine.valid))
    throw new Error('Expected eight aligned RoomScope sensor rows.');
  const probabilities = engine.predict(checkpoint.model, rows);
  const index = engine.decision(probabilities);
  return {label: index < 0 ? 'Uncertain' : checkpoint.labels[index], probabilities};
}

if (require.main === module) {
  const input = process.argv[2];
  if (!input) throw new Error('Usage: node tools/predict-checkpoint.cjs WINDOW.json');
  console.log(JSON.stringify(classify(JSON.parse(fs.readFileSync(input, 'utf8')))));
}
module.exports = {classify};

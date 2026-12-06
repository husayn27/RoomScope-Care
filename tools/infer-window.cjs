// Replay the frozen room model on the Pi using exactly the browser inference code.
const fs = require('node:fs');
const engine = require('../outputs/RoomScope-WiFi/fusion-model.js')();
const activity = require('../outputs/RoomScope-WiFi/activity-check.js');

function loadClassifier(profile) {
  if (profile.schema !== 'roomscope-profile-1') throw Error('Expected a RoomScope private profile.');
  const active = profile.models.find(entry => entry.key === profile.layout)?.value;
  if (!active?.model || active.version !== 7) throw Error('Expected the active version 7 model.');
  const trials = profile.trials.filter(t => t.layout === profile.layout && active.rounds.includes(t.round));
  const reference = activity.fit(activity.examples(trials, engine));
  if (!reference) throw Error('The saved room reference requires complete training rounds.');
  return function classify(rows, options = {}) {
    if (rows.length !== 8 || !rows.every(engine.valid)) throw Error('Expected eight aligned sensor samples.');
    const probabilities = engine.predict(active.model, rows);
    const index = engine.decision(probabilities);
    const assessment = activity.assess(reference, engine.encode(rows), index, rows, {turn:3, ...options, probabilities});
    return {prediction:index<0?null:engine.labels[index], activity:assessment.title,
      guess:assessment.guess, evidence:assessment.evidence, probabilities};
  };
}
if (require.main === module) {
  const [file, roundArg='6', labelArg='3'] = process.argv.slice(2);
  if (!file) throw Error('Usage: node tools/infer-window.cjs profile.json [round] [label]');
  const profile = JSON.parse(fs.readFileSync(file,'utf8'));
  const trial = profile.trials.find(t=>t.round===Number(roundArg) && t.label===Number(labelArg));
  if (!trial) throw Error('Trial unavailable in this room profile.');
  const classify=loadClassifier(profile);
  for (const start of [0,8,16]) console.log(JSON.stringify({start, ...classify(trial.rows.slice(start,start+8))}));
}
module.exports={loadClassifier};

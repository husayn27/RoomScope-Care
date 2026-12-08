# RoomScope activity validation

**Station names.** The current firmware and dashboard use A for radar plus thermal, B for radar only, and C for bedside sensing. The December 5–6 records below use the station IDs at acquisition (B carried thermal). Historical scores and recordings refer to that installation.

**Development and prospective evidence.** The frozen five-class model scored 74/75 windows across the same five rounds used during design (thermal control 73/75). The later prospective recording contains one seated trial: 3/3 windows correct. It covers one posture, one room and one person. Neither number estimates fall sensitivity or performance in a new room.

December 5, 2026 · One room, one sensor layout

## Pi phone overview update, December 6

The descent watch requires a measured downward thermal transition and corroborating radar evidence for a possible fall. Loss of thermal contact on its own enters a tracking check. An out-of-view stationary echo near the calibrated doorway cannot confirm a fall. A corroborated exit pauses tracking and a corroborated return resumes it. The phone can dismiss the current watch message locally. A new event or escalation is displayed again. The phone also has a persistent display switch for fall-watch messages. Other alarms remain visible.

The saved standing-to-floor clip triggered at 8.856 s from recording start. The saved walk to the doorway ended at the door without a possible-fall alert. The latter clip includes a temporary contact check before the doorway ranges settle. These are development recordings. Prospective falls, complete exits under wall power and the false-alarm rate per occupied hour remain unmeasured.

On the phone, an accepted bedside estimate can remain visible for up to 10 s from acquisition during continuous corroborated stillness. Its age appears when fresh data stops. This is historical display time. It does not increase the sensor's measurement rate or count as evidence for an abnormal-vitals alert. Current accuracy and live measurement availability after this change remain unmeasured.

## Current model

The bed-posture revision correctly classified **74/75** four-second windows (98.7%). The previous fusion model scored 72/75. The revised thermal-only control scored 73/75. Both revised models correctly labeled 14/15 sitting windows and 15/15 lying windows. The remaining sitting window was uncertain. The previous fusion model called all three windows of one seated trial lying down.

| Held-out round | Bed posture fusion | Matched thermal | Previous fusion | Original thermal CNN |
| --- | ---: | ---: | ---: | ---: |
| 1 | 15/15 | 14/15 | 15/15 | 14/15 |
| 2 | 15/15 | 15/15 | 15/15 | 14/15 |
| 3 | 14/15 | 14/15 | 12/15 | 12/15 |
| 4 | 15/15 | 15/15 | 15/15 | 15/15 |
| 5 | 15/15 | 15/15 | 15/15 | 13/15 |

## How to interpret the result

The 25 confirmed trials cover five activities. Each outer fold holds out a complete round, including its empty-room recording. Each 12-second trial contributes three adjacent, non-overlapping windows. The denominator includes uncertain windows. Across the five development rounds, the new model gave an activity for 74 windows and abstained on one. The caregiver display separately checks for disagreement with the live presence sensors.

For a window initially classified as sitting or lying, the new stage compares the observed thermal image to a per-pixel empty-room reference derived exclusively from training rounds. It estimates the center, spread, orientation and strength of the warm region. The fusion version additionally uses movement and stationary ranges at each radar and the fraction of valid reports. A distribution fitted to whole-trial averages refines the relative sitting and lying probabilities. The matched thermal control has the same revision and receives thermal features alone.

The improvement in seated-window count was shared by thermal and fusion. The net advantage over matched thermal remains one window. These same five rounds informed architecture development, and all predate the move of station C to the left wall. New labeled trials are scored with frozen models before training. Paired comparisons to the prior version are recorded only when both models trained on the same rounds.

## First prospective trial at the current mount

Round 6 started with one new seated trial on the edge of the bed. All 24 synchronized samples were accepted. The new fusion model, matched thermal-only model and previous fusion model each correctly classified all three consecutive windows before the label was saved. This is one independent activity trial. It confirms sitting worked in this position, while the three-way tie provides no evidence of a prospective advantage. The models stayed frozen and this trial is excluded from the five-round development benchmark.

## Repeating the test in RoomScope Care

Open the existing WiFiTrial.html file in the same Chrome profile to use saved USB permissions and labeled data. Open Room setup, enter the width, depth and the three wall offsets, then save. On horizontal walls measure left from the right end. On vertical walls measure down from the top end. Check one floor mark separate from the points used to adjust the ranges.

For the internal research view, append `?view=research` to the existing dashboard URL. In Validation, freeze the model before starting a new round. Record all five activities in a different order on a separate day or with a different consenting participant. Use independent labels, for example a second observer's notes. Include warm empty bedding, sitting on the edge of the mattress, and lying under a blanket. Keep missed and uncertain cases. Record interruptions separately: reported activity accuracy covers accepted trials with synchronized inputs. Do not count windows from the same recording as independent people or sessions.

Compare the frozen model and each available single-sensor control on the same windows. Inspect per-class confusion, occupied-room false empties and per-round differences. Repeat floor marks at the centre, chair and bed edge and save their error and fraction of valid seconds. Check bedside coverage separately at bed and chair. To assess rate accuracy, collect a synchronized independent reference measurement; sensor availability alone cannot establish rate error.

Use Export comparison to retain the geometry, model version, grouped results, prospective predictions and measurement checks. Resume model updates only after the test series is finished. For the demonstration, Record 20 s clip captures the room dashboard locally with the live status and clock.

The five-activity replay uses the latest complete round used in grouped validation. It plays each of the five actual 12-second trials at double speed. The confirmed label and the two held-out model predictions are distinct fields. Predictions were generated from folds that excluded that entire round. The replay uses the original quarter-degree samples and a common 18–32 °C color scale across all five activities.

## Unfamiliar activities

The default caregiver view shows the activity estimate, current observations, location and bedside status. Technician controls and benchmarks are available at `WiFiTrial.html?view=research`. The activity reference uses only trials from the active model's training rounds and room geometry. A geometry change or unavailable input suspends comparison. Guided movement checks save descriptive results locally and leave the training set alone.

Each four-second window is compared with two distinct rounds per candidate activity using thermal shape and change, both radar channels and bedside presence and motion. Per-class limits come from distances to other training rounds. The research view retains the reference check. The caregiver view combines that check, learned posture probabilities, and observable motion to describe a likely activity. A change and return in thermal contrast across neighboring patches can be reported separately, including during familiar postures.

On the original 25 recordings, holding out an entire round for testing kept 74 of 75 known windows inside at least one activity reference. This counts acceptance by any class, not correct posture labels. In a second test each window's true activity was also removed from the reference. This rejected 18 of 75 windows as unfamiliar (15 walking, 3 empty, 0 standing, sitting or lying). Adjacent windows share a recording. These results do not establish recognition of particular untrained activities or falls.

Use Room setup → Check an activity estimate for a seated still control, a seated arm movement, or a comfortable seated forward lean. Each run has a five-second lead-in followed by three independent four-second windows. Incomplete windows display “No aligned data.” To repeat the offline checks, run `node work/activity-check-test.cjs /path/to/RoomScope-labeled-trials.json` from the extracted project.

## Activity descriptions

The caregiver dashboard composes an activity estimate from room-specific posture and current motion. New descriptions use the path of a connected warm region in the rotated thermal view, changes in neighboring pixels relative to seated or standing references, and continuous range trends. The activity card, guided checks, and live video use these descriptions. The dedicated fall status comes from the bedside sensor and its operating mode.

Replaying all five development rounds with each test round excluded from classifier and reference fitting gave the following output. Walking, standing and lying matched the recorded activity in all 15 windows each. Thirteen of 15 seated windows were described as seated. One was described as moving and one as lying. Fourteen empty windows matched the empty profile and one indicated possible occupancy. The test recordings informed development choices. These counts describe one participant and room.

With all walking examples removed from the reference and the trained classifier's votes withheld, the motion rules described movement in all 15 walking windows. Four explicitly said walking across the room. The other descriptions included one seated and one gesturing interpretation. Direction, bending, localized reaching and up-and-down motion rules were also exercised on constructed signal trajectories at four camera rotations. Physical verification of a particular new action needs a separate observation. Floor contact and exact limb movements are unresolved with the installed inputs.

Reproduce the caregiver replay with `node work/activity-check-test.cjs /path/to/RoomScope-labeled-trials.json --full-replay`. Prospective guided checks leave model parameters fixed and store the three descriptions and per-window evidence locally.

In a guided seated arm-raise trial the first revision returned sitting upright in all three windows. After adding room-specific resting-motion references, a repeat yielded moving, moving while seated, and moving while seated. Recording on the repeat was already in progress at the start cue, so the last two windows give the clearest timing comparison. The gesture-specific description did not activate. The prototype has one repeat in this condition.

## Low seating and brief vertical movement

The room profile yielded 15 seated reference windows covering five rounds. For a lower seated estimate, the two radar ranges, horizontal image position and thermal region dimensions must resemble recordings from at least two rounds. The top and center of the region must remain below the matched references throughout the window. Depth changes, cropped lower regions and missing ranges suppress this interpretation. A low stool or a crouch can produce similar readings.

Station B's firmware reports at a nominal five frames per second. The dashboard now keeps a short in-memory history at that cadence to evaluate a whole-region rise and return with radar movement at stable distances. It rejects incomplete sequences, one-frame spikes and a top edge rising by itself. A bend and rebound can still resemble hopping. A jump that passes between samples can be missed. Neither estimate triggers a fall alert.

All 75 held-out windows from the existing recordings kept their prior caregiver descriptions. Those recordings were collected at two samples per second and contain no labeled hops or floor sitting. Constructed signal tests cover four camera rotations, normal and lowered seating, wrong distance, clipped view, up-and-back motion, arm extension, lost radar and timing gaps. Physical sensitivity and false-alarm rates for these two activities remain unmeasured.

## Bedside heart and breathing availability

In a passive 60-second window with C on the left wall, the dashboard received online status in all 60 one-second buckets. In 46 buckets it received at least one stationary-present report and displayed both estimates. The subsequent overview showed 62 bpm and 18 breaths/min. This observation used the installed firmware before the polling update. It measures availability of reported estimates. No independent reference instrument or labeled posture was present for this check.

The earlier five lying-on-bed trials contained 51 breathing estimates and zero heart estimates in 120 stored snapshots. The empty-labeled trials also contained estimates. The old recordings predate the wall move. Firmware status, sample age and room occupancy affect how these values should be interpreted.

The dashboard now reports heart and breathing independently. A previously valid value can appear with its age for up to 30 seconds during a brief interruption while the same station still reports presence. Losing presence, switching mode or losing contact clears it. The main number only shows a qualified estimate. The optional station C polling firmware adds acquisition timestamps, limits individual measurement query waits to 500 ms and publishes the rates before the slower sleep-status queries. Live availability above describes the original board software. Run `node work/bedside-vitals-test.cjs` to check display and freshness rules.

## Visitor pause and room occupancy

The USB caregiver dashboard suspends individual location, activity, and bedside readings when the occupancy check latches. The activity classifier's training set supplies the room's empty thermal reference and the usual spread between moving and stationary ranges. An occupancy decision sits upstream of that classifier. It combines distinct warm regions, two room radars, bedside presence and motion, and Wi-Fi motion when a quiet reference is available. The two intersections of a pair of range circles alone never indicate two people.

In the first 15-second labeled visit, one person sat while another stood apart. The initial detector missed the visit in all 57 paired reports. Two warm regions appeared in 52 reports and neither radar exceeded the learned spread threshold. The revised rule also accepts separated thermal regions, presence at both room radars, movement at a room radar, and a stationary bedside return reporting a valid rate. Replay paused at 6.347 seconds and stayed paused in the final 44 reports. This trial informed the revision and is development evidence. It cannot establish sensitivity.

Round-held-out replay of 25 earlier empty and individual activity clips (600 samples) produced zero pauses. Those recordings lack the live Wi-Fi quiet-reference state and bedside geometry for the current mount, so replay cannot exercise every route. The detector can miss aligned, occluded or stationary visitors. A latched pause persists through a sensor dropout or page reload. The original release used eight continuous seconds of empty-room evidence or a caregiver confirmation. Automatic one-person recovery is described below.

The optional 15-second occupancy check in Room setup exports time-aligned measurements, the observer's count and the detector state. Its labels do not enter the single-person activity training set. The original interface also provided a manual visitor control. Automated and manual pauses also suppress the personal readings in recorded caregiver clips.

## Visitor entry during motion

A second labeled 15-second recording began with two people already in the room. All three stations were reporting. In the first five seconds the detector saw separated thermal regions in 16 of 25 paired reports. Station C reported no still target in those 25 reports. The old dashboard first paused at 9.465 seconds. These times are relative to recording start, not the door crossing.

The revised detector can also use two persistent horizontal warm regions supported by both room radars, even when the bedside station cannot estimate a rate. It tracks the positions of both regions across fresh reports and checks multiple temperature contours. The single-person and empty-room recordings set a room-specific separation threshold. Two room radars corroborating motion allow this route to work while C is unavailable. A slower confirmation is possible with continuing bedside presence and both room radars reporting a target. A stationary heat source or an obscured visitor can still affect the result.

On replay of the new development clip, the revised rule first paused at 3.224 seconds. On the earlier visitor clip, first pause stayed at 6.347 seconds. No false pauses occurred on round-held-out replay of the 25 archived empty-room and individual clips (600 reports). These two visitor recordings informed development and do not establish general sensitivity. The entry-check recorder now supports five seconds of single occupancy followed by a visible visitor-entry cue and fifteen seconds of observation, marking the cue separately from when the detector latched.

## Automatic recovery after a visit

The USB caregiver dashboard now pauses and resumes individual tracking automatically. During a pause the guard checks a six-second window of fresh paired observations. To resume with someone still present, the latest observation must show a single warm region of plausible width and returns from both room radars. At least 4.5 seconds of the window must support this interpretation. Separated thermal regions, conflicting multisensor evidence, loss of necessary coverage, or a long sampling gap restart the evaluation. The eight-second empty-room recovery remains available. Occupancy is an estimate; an occluded visitor can resemble a single person.

Replayed each of the two real visitor clips followed by each of twenty single-person clips. Each solo clip's round was left out when fitting the room reference. Across the 40 stitched transitions the revised detector held the pause throughout both visitor clips, then resumed in 33 transitions within approximately 5.6–8.7 seconds of switching streams. The other seven remained paused through the end of the single-person clip. These are repeated combinations of the same recordings, not independent physical departures. Deterministic tests exercise repeated visits, loss and restoration of coverage, short occlusion, a broad merged warm region, and the existing empty-room release.

## Complete doorway visit

The first 46-second full visit contained 230 paired sensor reports. The operator cued entry at 8 seconds and exit at 26 seconds. The original dashboard missed the visit. A warm region persisted near the resident while a second region appeared diagonally. The regions later merged, even though the right-wall radar continued reporting movement at a different distance.

The revised detector learns the thermal position and stable radar ranges before entry, then looks for a second warm region and repeated range changes while the original region remains visible. During a pause it checks the radar that changed at entry before treating a single thermal region as evidence of departure. This route needs no bedside heart-rate lock. Timing windows restart after gaps in coverage.

On replay, the system paused 3.819 seconds after the entry cue, stayed paused through the visit and resumed 12.008 seconds after the exit cue. The recording informed this change. Cue times approximate the crossings. Earlier controls produced zero pauses in 25 empty or solo clips and a continuous pause after initial detection in both two-person clips. In 32 of 40 stitched visitor-to-solo transitions the guard resumed during the solo clip. The previous version resumed in 33. These short clips end while some visits are still paused, so they cannot establish an exit success rate for a real room.

## Visitors with connected thermal silhouettes

The USB occupancy guard now retains the frequently warm cells and upper footprint size of a recent single resident. A continuous region that retains most of those cells and grows substantially is corroborated against moving and stationary ranges from the two wall radars, with additional routes for bedside presence and Wi-Fi motion where available. The rule checks repeated changes at the same radar. After corroboration, a merged footprint can keep single-person tracking paused when motion subsides.

Synthetic regressions cover a connected footprint from the first visitor frame, range baselines at three positions, camera rotation, a still visitor and automatic recovery. Thermal expansion alone, one anomalous radar and a simulated moving single person with two changing ranges and no retained stationary return did not trigger the merged-footprint route. The saved full visit again paused 3.819 seconds after its entry cue and resumed 12.008 seconds after its exit cue. Neither timing improved on that clip. The 25 single-person/empty controls had zero pauses. Across the 40 stitched departures, 31 resumed before the solo clip ended, compared with 32 before this change. No independent labeled physical visit with overlap from the first frame has been evaluated.

## Observer-marked doorway protocol

In Room setup, expand Record an occupancy check and select Observed doorway trial. One resident starts inside. The observer taps the crossing button as the visitor's torso crosses the threshold in either direction. Only mark actual crossings. The button labels the export and has no connection to the detector. Start with five seconds of normal solo occupancy and finish with at least fifteen seconds after the last departure. Choose Finish trial, then Save occupancy check. The recorder normally stops after 90 seconds. A marked departure retains at least 15 seconds of follow-up, including when Finish trial is selected. Timing is relative to the observer's tap, with human reaction and sensor sampling error.

| Case | Action | Failure to look for |
| --- | --- | --- |
| Clear view | Walk in normally, stand apart for 12 seconds, leave. | Missed or late entry or exit under favorable conditions. |
| Thermal overlap | Pass directly behind the resident as viewed by B, stay 12 seconds, leave. | Missed entry or a premature resume while two remain. |
| Bed and chair | Resident lies in bed for 10 seconds. Visitor enters, sits for 20 seconds, stands and walks for 10 seconds, then leaves. Mark the entry, sitting, standing and exit. Keep the resident in bed for the 15-second follow-up. | Tracking resumes while both are still, identifies the visitor’s chair movement as resident activity, or fails to resume after exit. |
| Both still | Sit apart for 30 seconds, then the visitor leaves. | The pause clears as motion stops. |
| Resident moves during exit | Resident stands and walks while the visitor leaves. | Tracking waits for an empty or motionless room. |
| Brief visit and re-entry | Visit for three seconds, leave for five, then repeat and stay longer. Mark all four crossings. | Two visits collapse into one or an exit is missed. |
| Door opens only | From outside, open and close the door twice without entering. | A moving door causes a false pause. |
| Resident moves alone | The resident walks to the door, turns around and sits down. Visitor stays outside. | A moving resident is counted twice. |

Run the clear-view, overlap and resident-alone cases first. Repeat on another session with the roles or route changed. Keep entire sessions separate for development and evaluation. Report successful entries and exits over all marked transitions, delay per detected crossing, false transitions, and pauses that end while two people are present. Treat a missing event as a miss even if the next motion makes the displayed count look right. Treat a telemetry gap as inconclusive. A target such as two seconds from crossing to a pause is a proposed acceptance criterion until demonstrated on held-out visits.


The first observer-marked overlap recording contained 373 paired reports over 74.776 seconds, with a maximum interval of 212 ms. The visitor was marked inside at 63.893 seconds and outside at 71.956 seconds. The live detector never paused. Exit latency is therefore unmeasurable. Only 2.820 seconds of data followed the exit mark in this first recording. Follow-up recording has since been extended automatically. A substantial thermal and radar change occurred earlier in the trial; its physical cause should be verified with the observer before assigning training labels to those frames.

## Resident thermal reference during a visit

The USB caregiver dashboard takes the per-pixel median and variation from recent single-resident frames. Entry can now be corroborated by a brief second thermal region followed by merged heat and movement at the same wall radar, or by a still bedside target with a current rate, movement beyond its configured range, and new localized heat. During these visits the detector compares the live scene to the pre-entry image to retain evidence of a seated visitor. Release uses fresh single-person evidence, restoration of the thermal pattern and the direction of the observed range change. The implementation has no dependency on trial start, cue times, observer taps or test case names.

Replaying all seven local recordings using the saved room profile produced these results. Numbers are relative to marks (or cues where specified). Early events remain timing errors when scored against the marks.

| Recording | Replay |
| --- | --- |
| Marked bed and chair, 20:35 | Paused 3.315 seconds before marked entry; paused on 251/251 reports during the marked visit, including 24/24 in the marked seated interval; resumed 6.241 seconds after marked exit. Originally never paused. |
| Marked overlap, 20:27 | Paused 0.165 seconds after entry, paused on 118/118 visit reports, resumed 2.626 seconds after exit. Originally never paused. |
| Marked overlap, 20:24 | Paused 24.515 seconds before entry mark and stayed paused through end, 2.820 seconds after exit. Timing mismatch unresolved. |
| Cued visit, 20:01 | Paused 3.008 seconds after the entry cue and resumed 4.008 seconds after the exit cue. |
| Cued visit, 20:31 | Missed. Cues are instructions, not observed crossing times. |
| Two fixed-count clips | First pauses at 6.347 and 3.224 seconds from recording start. Neither recording includes a marked crossing. |

All 25 archived empty/solo controls had zero false pauses on round-held-out replay. Thirty-one of forty stitched visitor-to-solo streams resumed by the end of the short solo clip, as before. The seven visitor clips are development and regression evidence; fresh prospective trials are needed for accuracy or latency claims. To reproduce the two-state traces and per-interval counts, run Node on work/replay-visits.cjs with the labeled room profile followed by the desired occupancy JSON files.

## Caregiver vital-sign display at handoff

An empty-room replay contained 46 plausible C1001 heart-rate values in 120 labeled samples. None of the 46 had corroborating single-person thermal and room-radar evidence when the corresponding round was held out of the thermal reference. This is a replay result in one room. The caregiver overview now also requires a stationary activity, live coverage and a fresh measurement after confirmation. The earlier availability figures above describe previous display behavior. The activity estimator can still report walking in an empty room.

## Stage 1 · Independent floor rules
Opt-in floor monitoring uses room-coordinate bed bounds, both radar range bands and connected thermal regions in display orientation. A drop in centroid and image height with radar motion followed by settling suggests a possible fall. Ambiguous low posture and unfamiliar estimates remain uncertain. Mat and intentional floor recording protocols are available in experimental settings. No labeled floor events exist in the frozen profile. Synthetic trajectories exercise precedence, bed exclusion and gaps. Physical sensitivity, camera placement and thresholds require measurement.

## Stage 2 · Alerts
Optional room-scoped alert ledger retains unacknowledged events until a named response. Local clock hours define night; detected exits start the return timer. Room-level floor, fall and offline checks continue during visitor pause. Audio requires a user gesture, notifications require permission, HTTPS webhook delivery depends on network and endpoint CORS. Browser monitoring requires a running tab. Repeat and visitor logic exercised synthetically; end-to-end nurse notification delivery and clinical alarm burden unmeasured.

### Stage 3 · opt-in raw vitals
Build with ROOMSCOPE_RAW_VITALS=1 and enable experimental vitals in Room setup. Legacy fields retain their original meaning. A separate raw channel retains even implausible returned bytes for inspection. Presence, motion, freshness and attribution gates precede display. Plausibility limits are engineering filters, and values outside DFRobot's specified measurement range have unknown accuracy. Normal limits default to 60–100 bpm and 10–25/min, with a 15 s alert delay. Capture with experimental vitals enabled. Run python3 tools/reference-vitals.py CLIP.json REFERENCE.csv [--offset-ms N] with utc_ms,heart,breath columns. Each reference point is matched at most once per channel. Bench accuracy, sustained abnormal alert sensitivity and limits of agreement are unmeasured.

### Stage 4 · missing sensor replay

Enable “Use available sensor models” for a seven-class exemplar model, fitted on development clips for the available modalities. Legacy full fusion has priority. Unknown classes require labeled examples. C fall mode contributes presence/motion only. Every included stream needs distinct fresh observations within 500 ms. Scores are reduced for incomplete masks. For each held-out development round the same sensor was removed from training features and test features. Correct counts include abstentions as misses. Prior inference blocked every incomplete mask. Live dropout recovery and seven-class generalization remain unmeasured.

|Available channels (q = thermal)|Correct / windows|Accepted|
|---|---:|---:|
|a|31 / 73|42|
|b|43 / 73|54|
|a+b|36 / 73|49|
|q|56 / 73|62|
|a+q|36 / 73|43|
|b+q|63 / 73|64|
|a+b+q|54 / 73|60|
|c|1 / 73|3|
|a+c|32 / 73|52|
|b+c|42 / 73|58|
|a+b+c|39 / 73|56|
|q+c|54 / 73|62|
|a+q+c|41 / 73|54|
|b+q+c|57 / 73|65|
|a+b+q+c|48 / 73|62|

### Stage 5 · empty-room activity
Enable “Require agreement before showing activity” to gate activity and vitals using fresh single-occupancy, thermal and radar observations. Empty, disagreement and missing input are distinct. Floor/fall rules take precedence. Export occupancy decisions in setup. Record confirmed empty long sessions using the five new hard-negative protocols, enable corroboration, then run node tools/empty-exposure.cjs CLIPS... for paired false activity episodes/hour and seconds. No long, time-aligned empty runs with both outputs have been supplied; before/after room rates remain unmeasured.

### Stage 6 · room placement
“Allow small station moves” remembers the current training geometry and thermal rotation. Same-wall displacements and dimension changes up to 0.10 m reuse that profile with a revalidation warning. Changed walls or thermal rotations require a separate calibration. Floor safety is computed in room metres using current anchors. A setup shortcut leads to the two-mark calibration: fit two radar biases at one mark, then retain the change only if a second mark improves RMS range error by over 1 cm. “Lock layout for demonstration” prevents installation edits. The system has no sensor measuring mount tilt. No measured repositioning or second-room transfer trial has been supplied.

### Stage 7 · recording-level study
Enable study metadata. Assign a pseudonymous participant, room, session and layout; freeze the split before capture. Prospective recorder exports are reserved for evaluation and are rejected by the experimental training importer. Run node tools/study.cjs PROFILE [CLIP.json ...] for round, participant and room folds, seven rows of class counts and an eighth abstention column. The N=0,1,2,5,10 adaptation curve requires independent target-room development and prospective recordings. Historical missing participant/room IDs are omitted from those folds.

Recruit 5–8 consenting adult volunteers across two rooms. In each room collect independently started sessions on different days. Counterbalance empty, walking, standing, chair, bed edge, lying on bed and on floor. Record intentional lowering, bending, sitting on floor, visitors crossing/overlapping and exits. For abrupt fall scenarios use a mannequin or qualified simulation team with a mat and spotter; do not ask residents to fall. Mark onset, floor contact, recovery, bed crossings, orientation, room geometry, session clock and reference-device times. Reserve entire participants/sessions as appropriate for prospective evaluation. Participant-out and room-out performance remain unmeasured.

### Stage 8 · temporal comparison
Enable 24-second causal HMM smoothing or import weights from tools/sequence-eval.cjs OUTPUT.json PROFILE [CLIPS...] and enable the temporal CNN. The dilated 1-D convolution trains on out-of-round development emissions. Each clip resets state, as do gaps and visitor pauses. Posture and bed crossings enter the alert evidence log; geometry still gates the night alarm. These data are short, predominantly steady postures. Transition recall and latency and flicker during natural room use remain unmeasured.
{"raw":{"flips":0,"observedSeconds":0,"flipsPerMinute":null,"correct":0,"total":0},"hmm":{"flips":0,"observedSeconds":0,"flipsPerMinute":null,"correct":0,"total":0},"cnn":{"flips":0,"observedSeconds":0,"flipsPerMinute":null,"correct":0,"total":0}}

### Stage 9 · thermal transfer experiment
Local files only. Run python3 tools/coventry.py DIRECTORY MANIFEST.json SOURCE.json, then node tools/pretrain-thermal.cjs SOURCE.json PROFILE [CLIPS...]. Manifest is a JSON array; each entry has file, label (matched 0–4), participant, session and columns (64 ordered header names or zero-based indices for a single view). Use header:false for headerless files, optional delimiter. Supply contiguous 10 Hz Celsius frames. Five frames average to one 2 Hz sample. Do not mix orientations, people or incompatible source classes into a single recording. The transfer run initializes the thermal convolution filters from source training and retrains the classifier on target development clips only. The prospective target set stays separate. The 0/1/2/5/10 comparison requires the actual Coventry files. Loader tested with generated CSV; no source corpus or transfer accuracy is represented as measured. Coventry uses the Grid-EYE family; identical sensor variant and mounting should not be assumed.

### Stage 10 · calibrated confidence
Run node tools/calibrate.cjs OUTPUT.json 0.90 PROFILE [DEVELOPMENT_AND_TEST_CLIPS...] then import the JSON and enable “Require calibrated confidence for activity”. Each sensor mask gets its own temperature fitted to out-of-fold development predictions. Select maximum empirical coverage meeting the target with at least five windows; otherwise abstain. Report includes ECE and the development coverage/accuracy curve and prospective results separately. Calibration is bound to training content and layout. It applies to the window classifier, taking precedence over smoothing; floor/fall rules remain independent. A target refers to the calibration data only.

### Local USB pilot comparison

All pilot switches default off. Browser/Node use built-ins and tools use the Python standard library. Regression replay exercises all 624 saved sensor rows with missing geometry and thermal dropout. The original window scorer accepts eight rows irrespective of elapsed time. The prospective chair clip has roughly 1 s intervals; it produces three **legacy** decisions but zero eligible new 2 Hz windows. The new temporal and calibration pipelines have no prospective result yet.

|Development comparison|Before|After|
|---|---:|---:|
|Thermal-only during dropout|No legacy estimate|56 correct / 73 eligible|
|Radar B + thermal during dropout|No legacy estimate|63 correct / 73 eligible|
|Raw to HMM · flips, held-out development rounds|11.05/min|3.68/min|
|Raw to HMM · correct, held-out development rounds|303/416|292/416|
|Raw to CNN · flips, held-out development rounds|11.05/min|3.68/min|
|Raw to CNN · correct, held-out development rounds|303/416|263/416|
|Full-mask ECE, out-of-fold development (temperature selected on these predictions)|0.086|0.105|

Flicker is measured within labeled recordings; gaps reset the sequence. The existing clips are shorter than the full temporal context. Long natural transitions, real floor/fall recall, empty false alerts/hour, vitals reference agreement, separate people/rooms and Coventry transfer remain open.

### Defaults and commissioning

|Setting group|Defaults|
|---|---|
|Floor and uncertainty|Off; thermal row 5, 20 s; bed rectangle unset (0,0,0,0 m)|
|Alerts|Off; sound and notifications off, webhook blank; repeat 60 s, offline 10 s, inactivity 900 s; night 22:00–06:00, return timeout 600 s|
|Resident vital estimates|Off; heart 60–100, breathing 10–25, abnormal delay 15 s|
|Partial inference and corroboration|Both off|
|Layout tolerance and lock|Both off; tolerance 0.10 m|
|Study and research recording|Off; participant, session and room blank; prospective off|
|Temporal, temporal CNN, confidence calibration|All off; HMM 24 s; CLI accepts accuracy target, e.g. 0.90|
|Thermal transfer|Local CLI only, no automatic download or installation|

For first live check, enable raw vitals only. In setup, confirm **Station C · raw firmware confirmed · C1001 responding**, then compare a still seated interval with an empty-room interval. For floor monitoring, enter the measured bed rectangle, verify camera orientation and the floor row and capture an empty reference. Browser alerts run while the dashboard is executing. An unattended installation needs independent supervision for browser/host outages and delivery testing.

### New-room installation and simulated transfer

Open Room setup → Check installation coverage to preview the draft dimensions and A/B/C placements without saving a new layout. To enforce a distance limit on **Save room setup**, enable “Require all room corners inside dual radar range when saving” in Experimental monitoring settings. Default off. The nominal cap defaults to 5 m and can be reduced to the actual configured usable range. This guard checks the exact farthest floor corner from each radar. It is only a necessary horizontal-distance condition. Less than 5 m of horizontal separation can still yield a longer slant range.

The footprint samples 50 × 50 cell centers with level inward-facing mounts, identical wall-normal headings for B’s thermal and radar, nominal radar half-angle 60°, thermal half-angle 30°, empty line of sight and a 7 m thermal presence ceiling. Posture recognition, crossing angle, ambiguous range intersections, sensor height/tilt, furniture, shadows, reflections, air flow and wireless interference are outside this geometric calculation. The C-to-chest control takes a separately measured straight-line distance; check both chair and bed. No vitals estimate is guaranteed inside the nominal distance. The floor-plan preview does not certify an installation or change the live classifier.

|Room, metres|Farthest from A / B|Both radar footprints|Both plus thermal|
|---|---:|---:|---:|
|3.04 × 2.438|3.03 / 3.28 m|75%|59%|
|4 × 3|3.82 / 4.27 m|75%|61%|
|5 × 4|4.98 / 5.39 m|74%|58%|
|6 × 4|5.35 / 6.32 m|60%|50%|

**Frozen model stress test.** Run node tools/room-transfer.cjs PROFILE.json. These are sensitivity results for the saved classifier, separate from the historical 74/75 grouped development result. All 25 development clips were seen during development. The later seated recording is reported separately in the JSON. Its slower cadence was accepted by the original eight-row classifier; it cannot establish four-second prospective performance. Physical test-room recordings used: zero.

Each range-scale scenario assumes all room dimensions, sensor-to-target distances and wall offsets scale uniformly. The model keeps the original radar states, Wi-Fi and bedside features. Thermal stress shifts the measured array one column and reduces contrast about the frame median to 75%; exposed pixels use that median. This represents one camera/viewpoint perturbation. No images or echoes were rendered from a second room. The conservative replay excludes an entire window when any active range exceeds the test cap. Such windows can reflect clutter and cannot be interpreted as a missed person or a confirmed empty room. The replay evaluates the frozen model decision only; visitor gating, alerts, fallback inference and caregiver-level outcomes require separate room tests.

|Development condition|Correct|Wrong|Model abstained|Outside range test|
|---|---:|---:|---:|---:|
|Original inputs, no nominal cap|75|0|0|0|
|Original inputs, 5 m cap|55|0|0|20|
|Distances ×1.25, 5 m cap|33|0|0|42|
|Distances ×1.5, 5 m cap|26|0|0|49|
|Thermal shift and lower contrast, 5 m cap|39|4|12|20|
|Distances ×1.25 and thermal change, 5 m cap|19|4|10|42|

**Intended replication test.** Choose a second nursing-home room with the same bed, chair, doorway and station arrangement. Keep the reference model frozen and record which minor adjustments were needed. In that matching room, measure chest distances and independently mark the doorway, bed edge, chair and an open floor point. Check radar location error and fraction of time localized at each. Test slow departures, warm empty bedding and a seated visitor. Record both successful detections and unknowns, with session boundaries, cue times, sensor availability and true occupancy. Freeze the model and keep this test set separate before using additional clips for calibration. An installation passes a capability only after it meets predeclared coverage, error and latency goals at its required locations.

Hardware references: [Hi-Link LD2410C manual](https://atta.szlcsc.com/upload/public/pdf/source/20240914/B05FAB673DEA8E2DA4942DF421E9CC23.pdf), [Panasonic AMG8833](https://industrial.panasonic.com/ww/products/pt/grid-eye/models/AMG8833), [Adafruit breakout](https://www.adafruit.com/product/3538), [DFRobot SEN0623](https://wiki.dfrobot.com/sen0623).

## Staff installation and guided calibration

Room setup shows the width, depth and a floor-plan preview. The A card identifies the LD2410C, B identifies the AMG8833 and second LD2410C, and C identifies the C1001. Select the actual wall and enter the distance to the sensor centre from the corner named on the card. The map and measuring instructions follow each edit. Saving uses the same RoomPlan coordinates as localization. Changing dimensions alone preserves the measured station offsets. Detailed instrumentation remains in the research view.

Calibration is opt-in. Ten cues alternate 20 seconds of preparation with 12 seconds of aligned readings, about 5 minutes 20 seconds at nominal cadence. First-pass examples cover empty, walking, standing, sitting and bed lying. A separate pass checks each activity again. Background tabs and visitor pauses interrupt collection. A temporary timing gap discards the incomplete four-second window. Staff can retry a step or cancel without replacing the saved profile. Whole-room range screening assumes the configured mounts, and the procedures assume the reference furniture arrangement.

The candidate blends at most 28% of a radar-plus-thermal example vote into the base probabilities. Three four-second windows per check activity give 15 nominal checks. Promotion requires a gain in total correct decisions, no class regression, and at least two correct per class. A usable activity check requires at least 12/15 overall and two per class. A thermal-background update requires correct heat presence or absence on 75% of check samples in every class and no per-class loss. The profile is specific to the measured layout, rotation and base model. Runtime visitor and vitals gates continue to apply. These thresholds are engineering choices.

| Comparison | Before | Applied result |
|---|---:|---:|
| Constructed ambiguous standing case, 15 synthetic check windows | 12/15 | 15/15 |
| Six complete development-round pairs, with repeated check windows | 90/90 evaluations | 90/90 evaluations |

Four additional round pairs were excluded for timing gaps. The historical rounds were used in base model development. These reused evaluations do not estimate generalization. The staff page, saved placement measurements and first countdown were checked in Chrome on the connected Mac. A full physical staff walkthrough, later-day performance, transfer to another room, clinical accuracy and changes in visitor or fall performance are unmeasured.

## Private Pi 5 migration kit

The local deployment runs the same activity dashboard and sensor gates in a single Chromium process on the Pi. A separate phone interface reads its latest results. The loopback service owns the private profile and raw station frames. The phone view expires if publishing stops. The packet bridge uses receiver timestamps and ignores duplicate HTTP observations.

The Mac regression suite passed with the saved profile. In a local browser rehearsal, the version 7 model restored, an existing seated clip replayed as three UDP station streams reached the eight-sample classifier, and the phone endpoint returned “Sitting upright”. After the streams stopped the reporting stations cleared. One earlier browser rehearsal did not assemble a complete window. Continuous acquisition on Raspberry Pi OS, the headless Chromium service, hotspot reconnects, display latency, real phone behavior, and real visitor / empty-room behavior after cutover remain unmeasured. Four firmware variants compiled for Arduino-ESP32 core 3.3.2. Boards were not flashed in preparation.

## Historical experiment · thermal disappearance with the floor out of camera view

This optional single-person check compares the direction of the last visible warm region with continued stationary radar presence and the two ranges recorded at the doorway. It operates separately from the activity classifier. A downward trace followed by stationary radar presence near the last location can raise “Possible fall”. A trace approaching the doorway followed by both radars clearing can support an exit. A known bed location suppresses the descent alert. Neither a missing frame nor losing a warm patch alone establishes a fall. Disappearance without a resolved explanation raises a room-check alert after 5.5 seconds of fresh observations. Exit evidence does not set the room occupancy count. Previously raised alerts require staff acknowledgement or dismissal.

| Check | Previous behavior | With thermal-loss checks |
|---|---|---|
| Synthetic downward trajectory disappearing below camera coverage, then stationary radar | Existing thermal floor rule needs a visible low region | Possible fall |
| Synthetic doorway approach followed by the room radars clearing | No doorway-specific comparison of disappearing heat | Exit signature observed |
| Thermal disappearance without directional evidence or a clear exit | No alert specific to this event | Location uncertain, check room |
| Replay of 26 existing development or activity-check clips, 624 samples | These clips have no annotated fall or exit | Four clips triggered a preliminary check, zero produced a thermal-loss alert |

Regression tests also exercise missing data, renewed visibility, doorway range order, descent near the doorway, persistent bedside presence, camera rotation, setup and alert acknowledgement. Archive replay used the saved empty-room reference and had no measured doorway mark. This does not establish fall sensitivity, exit specificity, latency in the installed room, false alarms per hour or clinical suitability. The original activity accuracy does not measure this behavior. Starting outside the view, abrupt loss between frames, visitors, occlusion and radar blind spots can leave a fall unobserved. The prototype cannot replace staff observation or an established fall-alert system.

### Historical diagnostic for a missed thermal-loss event

Room setup offers a 20-second labeled sensor check for a normal chair sit or a normal exit. A separate detector instance records the oriented thermal regions, paired ranges, timing, motion, qualified descent, stationary duration and candidate outcome alongside the raw thermal and radar samples. The download includes the layout, doorway mark if available, enabled state and thermal background. Starting a recording does not arm or retrain the detector. An operator-flow regression checks export and replay evidence with the feature off. These controls cannot establish sensitivity to actual falls. The reported missed event has no exported sensor trace available for attribution.

## Current release · supervised room tracking check

The operator dashboard no longer evaluates or publishes the experimental fall or floor rules. The old doorway opt-in is ignored. Existing active alerts from that feature are retired with a timestamp in the historical log. Other room alerts retain their prior state. The phone mirrors the operator dashboard.

The replacement is a supervised 20-second recording available in Room setup. The first five seconds establish a standing reference. The final 3.5 seconds summarize thermal visibility and radar presence. A rapid downward change seen across multiple frames is reported as an observation. Missing samples, multiple warm regions, station changes and conflicting evidence can produce an inconclusive result. Saved JSON contains the expected action, the observed result and sensor readings. The check does not train on the operator's selected action.

Automated checks cover lower posture, disappearing heat with remaining radar presence, clearing both sensors, conflicting bedside presence, transient image changes, offline data, visitor pauses, export and retired-alert history. Replaying 26 shorter historical recordings with their actual endpoints produced 13 continued-visibility observations and 13 inconclusive results. These recordings lack labels for the new chair and doorway protocol. Physical results for the revised check and fall-detection performance are unmeasured.

### Seated-reference transfer experiment

The experimental test in Room setup uses five seconds of seated thermal and radar observations as its local reference. A sustained rise, rapid descent below that reference with radar motion, and a continuously visible low target with stationary radar at a compatible range can yield a possible-fall pattern. The test can also recognize a return to the chair reference. Missing floor coverage, dropout or conflicting evidence can leave the outcome inconclusive. Results stay in the trial and its export. The caregiver alert engine is never invoked by the trial.

The synthetic inputs exercise a positive descent, ordinary return to the chair, disappearance below the camera and interrupted streams. The same rule runs on guided recordings and can be replayed offline on an exported JSON. Room setup includes a clearly labeled synthetic positive example. Live dashboard video recording can now save a companion sensor trace. Earlier videos contain no companion stream. No newly recorded fall or transfer has yet been verified with this detector. Sensitivity, false alarms per hour and transfer across rooms are unmeasured.

### Thermal orientation

The setup preview uses station B's rendered thermal canvas. Both rotation controls change the same coordinate transform used by the movement check. Manual corrections are stored per room layout and included in new private profile exports. Untouched layouts use the previous 270° rotation. Regression tests cover persistence, room isolation and image-to-detector coordinate agreement for all four rotations.

The 84-sample chair trace from December 6 remained inconclusive under the seated-transfer rule at all four rotations. Comparing the early reference with seconds 6–9.5 at its recorded orientation, the median vertical position of the four hottest raw cells moved from row 3.5 to row 2.0 (row 0 at top). The selected warm region's centroid moved less than one row. These features measure different aspects of the image. The clip has no independent orientation or posture markers. Mount orientation and fall sensitivity cannot be established from it.

### Bedside display timing on the Pi

A corroborated bedside interval now starts on the sensor observation. A pulse acquired during that interval can reach the display on the next repaint. A new interval invalidates the old held reading, including when bedside contact disappears between repaints. In the ordinary display, an uncertain or unavailable posture can show a measured rate when both room radars have fresh stationary-only returns and the existing single-person thermal, radar and bedside checks pass. An explicit walking estimate, absent bedside target, visitor pause or empty room continues to suppress it. Synthetic regressions cover each of these branches. Live seated availability and accuracy against a reference device after deployment remain unmeasured.

### Verified Pi deployment and bedside follow-up, 6 December 2026

The Pi installer observed radar A, radar and thermal B, bedside C and a full inference window. The phone accessed the Pi-hosted view. After the bedside timing update, a 30-second physical check recorded 33 separate C acquisitions in sleep mode, all with presence. Eight were stationary and all eight contained a qualified heart rate. The phone-view endpoint had a number on 8 of 85 polls, including any explicitly labeled last readings. The most frequent blank-state reason was movement detected. Acquisition and display denominators differ. Stillness classification against labeled motion, agreement against an independent pulse device, long-term uptime and generalization remain unmeasured. Earlier deployment-pending notes above describe the stage when they were written.

A synthetic sustained descent in the bed zone bypassed the low-shape warning branch as designed, but still triggered a possible-fall warning through a separate descent path. Bed-zone evidence does not exclude every bed-transfer false alarm. This release preserves the behavior on the deployed Pi.

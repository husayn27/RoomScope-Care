# RoomScope activity validation

December 5, 2026 · One room, one sensor layout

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

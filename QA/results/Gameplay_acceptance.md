# Build 19 independent gameplay acceptance

The finished Web bundle contained 817 files. Both complete desktop WebKit campaign runs started and finished on the same bundle digest, `1d3aeab28e78693ff7be586ecb664cab66fb5599731877679d25b1c644ca7ae2`. The report checks filenames and bytes. The native iPhone archive still needs Xcode and a signing account.

| Check | Result |
| --- | --- |
| English and Traditional Chinese campaigns | Both cleared 48/48 normally in the accelerated fixed-step test, crossed S06 into S07 offline, retained 40 gear and 96 route signs, and replayed the earned ending after relaunch. Zero uncaught faults, missing resources, external requests or purchase requests. |
| New rider and old saves | A physical tap went directly to flight in both languages. A physical drag changed the single objective from steering to the ferry ticket. Pause/resume, optional three-page prologue, the four tested menus and S07/S48 legacy checkpoints passed. |
| Input and save stress | Six suites passed, including damaged saves, concurrent progress updates, repeated controls, three seeded 100-operation menu runs and interrupted flight. |
| Guardian escape UI | In S28, a player deliberately avoiding its moving ring saw a localized hint and withdrawal countdown in both languages. The guardian withdrew without granting a clear, and Retry with Assist immediately relaunched S28. |
| Artwork | Five native-test JavaScript groups decoded the packaged art and drew it on an actual desktop WebKit canvas, including 72 spirit and 48 guardian atlases. Zero missing resources or script failures. |

## Matched engine comparison

The two tested builds used the same steering policy and seeds 11, 22 and 33. The learner starts each stage with starter equipment. The campaign pilot carries earned equipment across 48 stages and may retry. The evade-only pilot deliberately refuses to engage a guardian after reaching it. These results describe the test pilots. The original supplied dodge-AI was unavailable.

| Measure | Build 18 | Build 19 |
| --- | ---: | ---: |
| Learner clears | 105/144 | 115/144 |
| Campaign clears | 144/144 | 144/144 |
| Evade trials resolved by 440 seconds | 38/42 | 42/42 |
| Region 4 learner clears | 11/18 | 14/18 |
| Region 6 learner clears | 13/18 | 15/18 |
| S15 learner, clears and median successful flight time | 2/3 in 82.3s | 2/3 in 79.0s |
| S15 carry, clears and median successful flight time | 3/3 in 75.7s | 3/3 in 75.7s |
| S46 learner, clears and median successful flight time | 2/3 in 105.8s | 2/3 in 105.8s |
| S46 carry, clears and median successful flight time | 3/3 in 100.2s | 3/3 in 100.2s |
| S48 learner, clears and median successful flight time | 3/3 in 100.7s | 3/3 in 100.7s |
| S48 carry, clears and median successful flight time | 3/3 in 101.1s | 3/3 in 101.1s |

The 42 evade trials reached 11 guardian withdrawals and 31 hull losses. 13 runs displayed a hint. The other pilots had no guardian withdrawals or unresolved runs. The learner missed all three attempts at S12, S19, S40, S45. These stages remain useful physical playtest targets. The 214/301/318-second clear times in the supplied report were not reproduced by these pilots on either build.

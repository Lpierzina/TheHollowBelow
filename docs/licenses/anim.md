# Human animation

Files: `public/assets/anim/human.bin`, built by `tools/assets/anim/build.py`.

## Motion capture (locomotion, idles, conversation)

Source: Carnegie Mellon University Motion Capture Database, https://mocap.cs.cmu.edu, in the BVH conversion by Bruce Hahne
(cgspeed.com, 2010 MotionBuilder-friendly release), which adds no restrictions of its own.

Terms as quoted in the release's READMEFIRST.txt: "This data is free for use in research and commercial projects worldwide." The data
itself must not be resold. We ship only clips cut, cleaned, retargeted and re-authored for our own skeleton inside the game; the raw takes
are not in the repository and must not be redistributed or sold as motion data.

Acknowledgement to include in the credits:

> The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217.

| Clip | Take | CMU description |
| --- | --- | --- |
| walk | 35_01 | walk |
| run | 35_20 | run/jog |
| sprint | 127_06 | Run |
| crouch_walk | 136_09 | Walk Crouched |
| back | 141_31 | Walk Backwards |
| strafe_l, strafe_r | 141_33, 78_29 | Walk Sideways, Foot to Foot; DefensiveMoveSideToSide |
| idle | 77_02 | standing |
| idle_folded, idle_hips | 111_28 | Standing still |
| sway | 140_07 | Idle |
| talk | 18_08 | conversation - explain with hand gestures |
| talk_tell, talk_show | 19_08 | conversation - explain with hand gestures (subject B) |
| idle_shift | 139_02 | Shifting Weight |

## Hand-keyed clips

Every other clip (hero attacks, guards, aims, rolls, reactions, interactions, jump, mantle, climb, sit, cheer, lantern and carry poses, the smith's work, pointing, thinking and beating time while talking, and what
each adventurer does while waiting to be chosen) is
original work for this project, keyed in the pose language of `tools/assets/anim/dsl.py`. No third-party animation, footage or painting was
traced or copied.

To rebuild, place the takes above in a folder, point `CMU_DIR` at it and run `python tools/assets/anim/build.py`.

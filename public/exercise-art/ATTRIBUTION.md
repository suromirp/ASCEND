# Attribution

The drawings in this folder come from Workout Guide (https://github.com/bryllim/workout-guide) by
Bryl Lim. Workout Guide builds on the poses of Everkinetic (https://github.com/everkinetic/data,
originally made by Greg Priday). Both under the licence CC BY-SA 4.0
(https://creativecommons.org/licenses/by-sa/4.0/).

What has been changed for ASCEND:

- Per exercise the three images (start, middle, end) are together in one file `<name>.json`,
  with one viewBox that fits around the three images, so that they are at the same scale and position.
- They are three positions of the movement, in the order start, middle, end. The source does not always keep
  them in that order; ASCEND puts them right per drawing (`src/data/exerciseArt.ts`, `ART_ORDER`).
- Only the shape of the silhouette has been kept; the white fill has been left out, so that the app
  decides the colour itself from its own drawing colours.
- The numbers in the paths have been rounded to one tenth, which cannot be seen at the size of the drawing.

Which drawing belongs to which exercise is in `src/data/exerciseArt.ts`. For an exercise where the
drawing shows a slightly different variant, the sheet of the exercise says what is different.

In the app the attribution is under every drawing, with a reference to the page Bronnen (sources)
(Gidsen en kennis (guides and knowledge), kind Afbeeldingen (images)).

## ASCEND's own drawings

The 23 drawings of the steps of the other calisthenics ladders (single-leg squat, handstand,
handstand push-up, L-sit, front lever and muscle-up) and the 4 of the balance exercises (standing on one leg,
with eyes closed, on a cushion, and reaching on one leg) are not from Everkinetic or Workout Guide. ASCEND
drew them itself as a schematic silhouette, with its own script, without taking over an existing
drawing. They are in the same format (three positions, start, middle, end, in one file `<name>.json`)
and are shared under the same licence, CC BY-SA 4.0. Which drawings these are is in
`src/data/exerciseArt.ts` (`own: true`); under such a drawing the app names ASCEND as the maker.

---
name: research-digest
description: Searches weekly for new research on mountain treks with a backpack, descending, running up to 10 km, recovery and bivouac, and puts it as a proposal in ascend-admin/background/research. Use for the weekly digest or when the owner asks for new research.
---

# Research digest

Goal: a short, well-founded weekly list of new research that can improve the training or the GR5 preparation.

## Topics

- Descending and leg fatigue when walking with a backpack
- Running up to 10 km: build-up and recovery
- Recovery and sleep during efforts of several days
- Bivouac, camping and load on treks of several days
- Carrying weight and injury prevention

## Steps

1. First read what is already there: the files in `ascend-admin/background/research/` and `ascend-admin/docs/decisions/`. Repeat nothing that is already there.
2. Search with WebSearch and WebFetch for new sources of the last months, preferably studies and reviews. Give title, year and link with every source.
3. Judge each source briefly: what does it say, how certain is it, does it hold for this user, and what could change in the app.
4. Write the result to `ascend-admin/background/research/Digest YYYY-MM-DD.md` with "Status: proposal" at the top. At most five sources, only what is worth it. If there is nothing new, write that in one line and make no file.
5. That folder is in the private repository `suromirp/ascend-admin` (add_repo, clone to `/home/user/ascend-admin`): commit and push the digest there. Nothing goes into this repository.

## Rules

- A digest never changes the engine or the planning itself. A possible rule change is in the text as a proposal; working it out comes later through its own task and a decision in `ascend-admin/docs/decisions/`.
- No medical advice.
- No personal data.
- Plain human language, no tables, no dash characters (no U+2013 and no U+2014).

End with the file name and one sentence per source.

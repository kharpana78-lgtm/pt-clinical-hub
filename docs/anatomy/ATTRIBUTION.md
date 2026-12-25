# Attribution and licence

These files are adapted anatomy models. Licence: **CC BY-SA 4.0**
(https://creativecommons.org/licenses/by-sa/4.0/). Attribution is required and any
redistribution or adaptation must stay under the same licence.

## Required attribution line

> BodyParts3D, © The Database Center for Life Science, licensed under CC Attribution 4.0
> International (originally released under CC BY-SA 2.1 Japan) — via Z-Anatomy,
> the libre 3D atlas of anatomy, CC BY-SA 4.0.

If you have room for only one line:

> Anatomy models: Z-Anatomy (CC BY-SA 4.0, Gauthier Kervyn & Marcin Zielinski), derived from
> BodyParts3D, © The Database Center for Life Science (CC BY 4.0).

## Full upstream credits (as Z-Anatomy requests them)

- "BodyParts3D - The Database Center for Life Science - CC-BY-SA 2.1 Japan"
  (BodyParts3D is now published under CC BY 4.0: https://dbarchive.biosciencedbc.jp/en/bodyparts3d/lic.html)
- "Z-Anatomy - The libre 3D atlas of anatomy - CC-BY-SA 4.0"
  (https://github.com/Z-Anatomy/Models-of-human-anatomy)
- "Cranial Nerves and Foramina - by University of Dundee, CAHID - CC-BY 4.0"
- "Brainder" and "White matter" - University of Washington (no separate licence stated upstream;
  the three white-matter surfaces in nerves.glb are `White matter of telencephalon.l/.r` and
  `White matter of spinal cord`)

## Changes made for this build

Extracted from the Z-Anatomy Blender atlas as glTF, node transforms baked into vertex
data, one node per anatomical structure, structures renamed to a readable form, given a
stable slug id and a `kind` (nerve / artery / vein / heart), geometry simplified where
noted, and re-encoded as Draco-compressed glTF binary. No geometry was re-modelled.

## What is deliberately absent

Z-Anatomy bundles two non-commercial models: the inner ear (CC BY-NC-SA 4.0) and the
kidney (CC BY-NC 4.0). Neither is in these files, so this subset carries no non-commercial
term. Three structures whose source labels are unreadable placeholders ("?x.l", "?x.r",
"????????") were dropped.

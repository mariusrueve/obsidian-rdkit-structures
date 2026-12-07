Three NSAIDs with their carboxylic acid highlighted.

```smiles
@highlight: [CX3](=O)[OX2H1]
@props: formula, mw, logp
CC(C)Cc1ccc(cc1)[C@@H](C)C(=O)O ibuprofen
COc1ccc2cc(ccc2c1)[C@H](C)C(=O)O naproxen
CC(C(=O)O)c1ccc(c(c1)F)-c1ccccc1 flurbiprofen
```

## Building the biaryl

```reaction
CC(C(=O)O)c1ccc(Br)c(F)c1.OB(O)c1ccccc1>[Pd]>CC(C(=O)O)c1ccc(-c2ccccc2)c(F)c1 Suzuki coupling to flurbiprofen
```

## Pattern

```smarts
[CX3](=O)[OX2H1] carboxylic acid
```

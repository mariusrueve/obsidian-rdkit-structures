# RDKit Structures demo

Every block below should draw. Switch between Reading view and Live Preview, and between light
and dark themes, to check each one.

## Molecules

```smiles
CC(=O)Oc1ccccc1C(=O)O aspirin
CN1C=NC2=C1C(=O)N(C(=O)N2C)C caffeine
C[C@H](N)C(=O)O L-alanine
[NH4+].[Cl-] ammonium chloride
```

## Caption, highlighting and properties

```smiles
@caption: Carboxylic acids highlighted, with formula, MW and cLogP
@highlight: [CX3](=O)[OX2H1]
@props: formula, mw, logp
CC(=O)Oc1ccccc1C(=O)O aspirin
OC(=O)CCC(=O)O succinic acid
c1ccccc1 benzene (no match)
```

## All properties

```smiles
@props: all
CC(C)Cc1ccc(cc1)[C@@H](C)C(=O)O ibuprofen
```

## SMARTS patterns

```smarts
[CX3](=O)[OX2H1] carboxylic acid
[C,N;!H0]~* C or N bearing hydrogen
[#6]~[#7,#8] carbon bonded to N or O
```

## Reactions

```reaction
@caption: Agents are drawn over the arrow
CCO.CC(=O)O>[H+]>CCOC(C)=O.O Fischer esterification
Brc1ccccc1.OB(O)c1ccccc1>[Pd]>c1ccc(cc1)-c1ccccc1 Suzuki coupling
```

```reaction
@mode: smarts
@caption: Amide coupling as a reaction SMARTS template
[C:1](=[O:2])[OH].[N;H2:3]>>[C:1](=[O:2])[N:3]
```

## Errors (these should show helpful messages)

```smiles
CC(C unclosed branch
C1CC unclosed ring
CN(C)(C)(C)C pentavalent nitrogen
```

```smarts
[C missing bracket
```

```reaction
CCO no arrow
```

```smiles
@highlight: [C
@colour: red
CCO invalid highlight pattern and unknown option
```

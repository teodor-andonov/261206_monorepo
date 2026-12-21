# Decisions

## D001. Register Objects independently of their computations

An architectural element dataset can outlive any particular script and accumulate work from several Computes. Give every Object its own identity and let Computes populate and modify its evaluated contents. Reuse scripts by pointing independently configured Compute Objects at the same file. [Prototype contract](https://github.com/teodor-andonov/261114_testlab/issues/152)

## D002. Derive participation from references and store order on each Object

Editing a binding in one place keeps parameter values and stack membership coherent. Multiple references to the same Object yield one participation, and write intent grants write capability. Each Object stores its stack order so consumers can read intermediate states and where a Compute runs remains explicit. [Relationship refinement](https://github.com/teodor-andonov/261114_testlab/issues/161)

## D003. Bind representations to the state they consume

A schedule or View may represent a model before later computations enrich it. Resolve references through evaluated snapshots so the viewport, Canvas placements and SVG export agree about which state the representation consumed. Keep these bindings and native geometry in runtime memory. [Representation refinement](https://github.com/teodor-andonov/261114_testlab/issues/161)

## D004. Keep workspace organisation separate from authored relationships

Group Object types and declared inputs and outputs in the UI so designers can find them. Keep a single ordered stack, including when a role is filtered, and use the same controls for a Compute wherever the designer inspects it. [Workspace refinement](https://github.com/teodor-andonov/261114_testlab/issues/168)

## D005. Keep Rhino3dm/OpenNURBS for the prototype

Native curves and B-reps support the existing facade and 3DM exchange without moving the architecture experiment to a different kernel. The standalone preference for SMLib with Rhino3dm interoperability belongs to later integration work. [Kernel direction](https://github.com/teodor-andonov/261114_testlab/issues/161)

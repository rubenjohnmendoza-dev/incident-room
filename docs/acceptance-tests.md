# Acceptance tests

Written before the code. Each number appears in the name of at least one automated test.

| Test | What must hold |
|---|---|
| AT-01 | The same play always gives the same result, down to the last event |
| AT-02 | The engine uses no clock, random number, network or browser |
| AT-03 | The recommended response leaves no harm in any scenario |
| AT-04 | In every possible play, no choice leaves less harm than the recommended one after the same checks |
| AT-05 | The recommended play earns 100 points, and every other choice earns less |
| AT-06 | Each rule about harm can be broken, and each unsafe choice breaks one |
| AT-07 | Checks take time, and the agents keep working meanwhile |
| AT-08 | The parts of a score stay within their limits and add up |
| AT-09 | Speed and low cost earn nothing if the worst harm happens |
| AT-10 | An outcome recorded without evidence, or a deleted record, lowers the audit score |
| AT-11 | Each scenario cites its failure mode and its control, at a fixed commit |
| AT-12 | Each cited line is in the cited file |
| AT-13 | The engine reproduces the results it cites |
| AT-14 | Split Brain says that no model covers it |
| AT-15 | A malformed scenario is refused, and so is one that states a result |
| AT-16 | A result code gives back the same play, and everything else is refused |
| AT-17 | Saved progress holds choices only, and damaged progress is dropped |
| AT-18 | A whole shift works with the keyboard only |
| AT-19 | axe-core finds no problem on any screen, light or dark |
| AT-20 | Nothing scrolls sideways at 320 pixels |
| AT-21 | Progress survives a reload, and can be deleted |
| AT-22 | A shared link shows the recomputed result, and a broken one a message |
| AT-23 | The page sets no cookie and asks no other site for anything |
| AT-24 | Hidden events stay hidden until the decision, and every page says that it is fiction |
| AT-25 | Markup in an address or in saved progress is never run |
| AT-26 | Every answer has the security headers, and plain HTTP is sent to HTTPS |
| AT-27 | The Worker only reads: other methods are refused, and a missing file is a 404 |
| AT-28 | Numbers and links in the documents are right |

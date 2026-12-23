# Proposal (not applied): grade in the order the pick was saved

Waiting on Jack. The fix is `lab/proposals/swapped-home-away-grade.patch` (collector and a
test). Nothing official was changed.

**What is wrong.** At a neutral site ESPN can swap which team is "home" after a pick is saved.
The grader uses ESPN's new order with the pick's old one.

**The one case found** (all 245 college and 230 NFL winner rows checked, Dec 23 2026): the
Dec 5 Big Ten title game saved as "IU @ UCLA". Indiana won 31–21, but the saved Indiana winner pick
reads **loss**. The UCLA +13.5 spread and the over were graded right, the spread only because
it covered in either order.

**The fix.** If the final lists the two teams in the opposite order from the saved matchup,
swap the scores before grading and save them in the pick's order.

**Checked.** The new test fails on today's code and passes with the patch; the whole suite
passes with it applied (537 of 537). It works together with the postseason patch.

**Needs a separate yes.** Correcting the two wrong rows (official pick 379457 and research
pick 379460, loss → win) would edit saved grades, so it was not done. It would move the
college winner record by one win.

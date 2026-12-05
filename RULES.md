# Colossus: the owner's standing rules

Rules the owner set in conversation, kept here so later sessions do not break them. Each names the test that fails
when it is broken. Older rules still live in code comments marked "owner's rule" (see CODEMAP.md); add them here as
they come up.

## The town (owner, 2026-11-28)

1. **A city builder in the manner of the classic Nile-valley builders.** You build houses and settlers come to live
   in them. Nobody is trained or assigned by hand. (`tests/economy.js`: startPop, settlersArrive, noTraining)
2. **Workplaces employ settlers from the town's houses** (each kind a different number) and produce nothing without them: farm, woodcutter, quarry,
   granary, well, watchtower, barracks, fire station; also market, smithy and stable. (`tests/economy.js`:
   staffedFromSettlers, workplacesProduce, emptyWorkplacesIdle, labourPriority, granaryStores)
3. **Fires** can break out where no staffed fire station reaches; a fire station puts them out.
   (`tests/economy.js`: youBeatItOut, fireStationPutsOut)
4. **The settlers build their own roads**: ways walked often enough become roads. (`tests/economy.js`: settlersWearRoads)
5. **The quest UI on screen stays small**: quests are picked from the town's Board; one line tracks the chosen quest
   and the full list collapses (O). This holds on the first day too. (`tests/economy.js`: collapsedOneLine, openLists,
   closesAgain, firstDayQuest, boardOffersQuests, maxThree)
6. **An uncluttered HUD**: on a 360x740 phone the HUD zones do not overlap. (`tests/load.js`, phone HUD zones)

## Houses, food and water (owner, 2026-11-28, second pass)

7. A level 1 house holds 5 people. Each house keeps food and water, 30 a level, starting at 30. Every 10 s an
   occupant uses half a unit of food and one unit of water. (`tests/economy.js`: houseNeeds)
8. Wells and bazaars send carriers with at most 100 water or food. Carriers prioritize occupied houses that have gone
   longest without supplies, and use spare supplies to refill houses they pass. Granary carts carry up to 80 food to bazaars.
   (`tests/economy.js`: wellCarries, granaryToBazaar, bazaarFeeds)
9. A house needs food and water to level up. (`tests/economy.js`: upgradeNeedsSupply)
10. Farms stand beside rivers. Wells stay off mountains, and woodcutters can be built anywhere in town.
    (`tests/economy.js`: farmNeedsRiver, wellNotOnMountain, woodcutterAnywhere, botSitesPass)
11. Farms grow for 60 s and harvest for 10 s. Carts divide the grain among friendly settlements with granaries
    according to population and deliver it there. With no granary, the local Hall receives the harvest.
    (`tests/economy.js`: farmCycle, harvestSharedByPopulation)
12. Workers are drawn where they work. Woodcutters walk to the nearest available tree, fell it, and carry nine wood
    back to their woodcutter. (`tests/labour.js`: woodDeliveredAfterFelling)

## Workers, demolition and materials (owner, 2026-11-28, third pass)

13. Workers come from homes within 3000 paces. Within 1000 there is no penalty; beyond it a worker walks in before
    starting and walks home and back every few minutes, absent all the while. (`tests/labour.js`: nearStartsAtOnce,
    farWalksIn, farTripsHome, nearNoTrips, outOfRange)
14. Every workplace gets a first worker before any gets a second, in priority order; a worker moves to a closer job of
    equal or higher priority, never down. (`tests/labour.js`: roundsSpread, priorityFirst, movesCloser, noMoveDown)
15. A building shows only the workers present. Farms, woodcutters and quarries make less when short-handed, on the same
    timer. Wells, bazaars and granaries reload in 10 s at full staffing. A bazaar with one of four workers takes 40 s.
    (`tests/labour.js`: drawnMatchesPresent, farmPartialCrewPartialYield, woodDeliveredAfterFelling, reloadByCrew)
16. Demolish your own buildings with a confirming second press; nothing comes back and what they held is lost. A
    house's people become homeless and take free places in other houses, else leave; the same when a house burns,
    is crushed or falls a level. (`tests/labour.js`: demolishConfirms, demolishRefundsNothing, homelessRehoused,
    homelessMoveIn, burnedHouseRehoused, downgradeRehoused)
17. Wood and stone for the hero: buy at your bazaar (the price rises and eases) or from the merchant; tasks, quest
    steps and camp stockpiles pay materials; standing at a staffed workplace (the overseer) adds half again.
    (`tests/labour.js`: buyPriceRisesAndEases, merchantTimber, taskMaterials, campStockpile, overseerHalfAgain)
18. Each building has its own design; the granary shows how full it is; houses show water jars and a grain basket
    while supplied; wells, bazaars and the 1000-pace reach of homes show as rings while building.
    (`tests/labour.js`: uniqueDesigns, granaryShowsFill, houseShowsNeeds, rangeNotes)
19. During the guided first day rival cannons hold their fire on your town and people. (`tests/labour.js`:
    firstDayNoShelling)

## Barracks (owner, 2026-11-30)

20. Each barracks employs four settlers, so a City's four barracks take sixteen jobs. (`tests/labour.js`:
    barracksEmployFour) The town bot builds another farm when more than one house has no food (up to one per three
    houses, plus one), even while jobs outnumber settlers. (`tests/economy.js`: hungryHousesGetFarm, farmCapThirdPlusOne,
    oneHungryNoFarm)

## The town plays like Pharaoh (owner, 2026-11-30)

21. Houses grow by themselves, as in Pharaoh: nobody pays crystals to raise a house. A house that a well carrier and a
    bazaar trader have both served in the last 90 s, kept at least half stocked with food and water for 20 s, grows a
    level, and its builders take the materials from the town store (hut to cottage: 20 wood; cottage to villa: 20 wood
    and 40 stone, and it needs furniture). It still falls back a level when food or water runs out for long; a villa
    also falls back to a cottage when its furniture runs out for 30 s. A house that fell back waits 90 s before it can grow
    again, so it does not flip between levels. (`tests/economy.js`: houseNoCrystalRaise,
    houseGrowsServed20s, noGrowthUnserved, growthNeedsHalfStockAndWood, villaNeedsFurnitureAndStone, villaNeedsStone,
    villaFallsWithoutFurniture, cottageFallsWhenHungry, growAndFallFx, growsWithRealCarriers, regrowWaits90s, textSaysHousesGrow,
    firstDayHintNamesGranary;
    `tests/firstday.js` plays the day without the old paid raise)
22. Wood and stone pay for upgrades: a town age costs 60 wood and 30 stone (Village), 120 and 80 (Town), 200 and 150
    (City), plus half the crystals it used to (4, 8, 14); a watchtower raise costs 40 stone, then 20 wood and 60 stone,
    plus 3 and then 5 crystals. (`tests/economy.js`: townAgeCosts, towerRaiseCosts, foragerRaisePaysMaterials,
    towerRaiseSaysStone)
23. Furniture is the town's first goods, like Pharaoh's pottery. A carpenter (employs 3; 30 gold, 30 wood, 10 stone)
    turns 10 wood into 10 furniture every 20 s with a full crew, slower when short-handed. Bazaar traders take up to 20
    furniture with their food to cottages and villas (each keeps up to 10), and villas use it up slowly (a full villa
    of 9 empties 10 furniture in about 3 minutes). (`tests/economy.js`:
    carpenterCost, carpenterFullCrew20s, carpenterShortHanded, carpenterNeedsWood, carpenterNeedsCrew,
    tradersCarryFurniture, villaFallsWithoutFurniture, villaFurnitureAbout3Min, furnitureInResBar; farm yield 150: farmYield150)
24. The town bot builds a well once it has two houses, raises its age past Village only once a well and a bazaar
    stand, and also builds a farm when its food store is under 40 and a house is hungry (up to one per two houses,
    plus one), a farm for every three houses ahead of hunger, a second woodcutter when the store has under 60 wood, a
    carpenter once a house is a cottage, a second bazaar when 80 food sits in store while 2 houses go hungry, and a
    quarry early when stone is under 60. (`tests/economy.js`: botFarmWhenStoreLow, botFarmCapHalfPlusOne, botFarmPerThreeHouses,
    botSecondWoodcutter, botCarpenterAtCottage, botSecondBazaar, botQuarryEarly, botWellAtTwoHouses,
    foragerRaiseNeedsWellBazaar)
25. A settlement may have up to 3 bazaars, as in Pharaoh: one trader carries 100 food a trip, so a big town needs more
    than one. (`tests/rpg.js`: marketsUpToThree)

## First day, quests and building (owner, 2026-12-01)

26. The first day's town chapter comes right after the crystal and is required; it teaches the economy one visible
    step at a time (DESIGN-tutorial.md). Required until 10:00 of the match: then the giant chapter opens and the town
    goals left stay as optional (session decision 2026-12-01, so a slow first-time player still reaches the giant; the
    owner may reverse it). A building goal short of wood or stone shows what it lacks, and after 3 minutes stuck the
    elders bring it. Giant goals stay last; barracks and soldiers wait for the giant chapter.
    The overseer is a helper opened from the town view (H, pad Y). (`tests/owner-1201.js`: townChapterAfterCrystal, onlyCharterAtFirst, townGoalsOneAfterAnother, landGoalsNeverGate,
    townChapterRequired, noGiantGoalsInTown, barracksOptional, harvestNeverHoldsLight, wavesOffInTownChapter,
    worldEventsOffInTownChapter, chainsShutBefore1200, stuckLoanAfter3Min, hOpensOverseer, padYOpensOverseer,
    hungryLineInHousePanel, pushedWarningsUnchanged; `tests/firstday.js` plays the day)
27. Board quests pay wood and stone as well as gold: half the old gold value as gold, a quarter each as wood and
    stone at the bazaar's buying price. (`tests/owner-1201.js`: questStepPaysHalfGold, questStepPaysWoodAndStone, questRewardSplit)
28. The build menu is sorted by purpose, as in Pharaoh: Housing, Food, Water and safety, Industry, Military,
    Expansion. (`tests/owner-1201.js`: buildTabsInOrder, buildingsInPurposeTabs, everyBuildingInOneTab, tutorialHintsNameTab)
29. No building goes up at once: each has a build time (`BUILD_TIME`, default 6 s). (`tests/owner-1201.js`: noInstantBuildings)
30. Town age never limits how many houses can be built. Town bots add housing when there are fewer than three
    vacant places, including houses under construction. (`tests/owner-1201.js`: noHouseLimitForPlayer, botsPaceHouses)
31. Player towns and outposts hold local stock. Construction commits local supplies first, then reserves and ships surplus from other friendly settlements. Caravans can cross neutral territory before roads are joined. Towns protect a population-based food reserve from exports.
32. Most buildings cost gold and materials. Housing plots are prepaid, starting at 5 food and 5 stone each. Each five existing or reserved plots in the settlement adds one food and one stone per new plot.
33. Each starting town has 1,000 gold in its treasury. A staffed tax collector visits occupied houses within 700
    paces and deposits the gold after returning. Houses without a visit generate no income. Town construction can
    use the treasury, and the Hall lets the hero withdraw gold for personal purchases.
34. Every static building snaps to the overview grid and reserves its footprint. A granary is 3 × 2, woodcutters and quarries are 2 × 2, and the Town Hall blocks one tile. Cancel returns to the hero. Migrants build prepaid homes as they arrive.
35. Local streets build instantly and cost nothing. They may start on any open tile in controlled territory. Roads, canals, completed buildings and reserved construction and housing plots cannot overlap.
36. Housing plots touch a completed road. Local deliveries use the connected road network. A staffed one-tile well serves connected houses within four tiles. A 2 × 2 water depot uses four workers to deliver water farther along the network.
37. Storage yards send workers for excess wood and stone when the settlement's ordinary stockpile is full. A yard
    holds up to 250 of each, available for construction or trade once delivered.
38. The map has twice its former width and height, and settlement influence has twice its former radius. Canal plans preview the total cost and potential farm banks. A hero digs from an existing river or canal in controlled territory, one tile at a time, for 10 gold and 5 each of food, stone and wood. Farms can use the banks of completed canals.

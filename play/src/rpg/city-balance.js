'use strict';

const CITY_BALANCE = {
  gold: 1000, loan: 1000, plotPrice: 5,
  mealInterval: 100, foodPerResident: 1, waterPerResident: 1,
  furnitureInterval: 300, furniturePerHouse: 1, pantryMeals: 2, furnitureReserve: 2,
  shortageGrace: 200, growthTime: 20, wellRange: 4,
  hallPrice: 300, hallMax: 7, hallMaterial: 50, hallCrew: 3, hallTime: 60,
  migrantInterval: 8, recruitRange: 14, recruitRefresh: 35, patrolRange: 14,
  wagonLoad: 80, foodLoad: 100, waterLoad: 100, furnitureLoad: 20,
  farmGrowth: 300, farmClearing: 120, farmHarvest: 70,
  farmYieldPerInterval: 5, farmStorage: 70, granaryCapacity: 2000,
  granarySize: 4,
  fireRange: 2, fireWater: 3, firePatrolProtection: 75, firePatrolRiskFactor: .25,
  fireSpreadInterval: 12, fireDamagePerSecond: .015,
  walkSpeed: 170, donkeySpeed: 390, saveInterval: 15,
  migrantSpeedMultiplier: 2, donkeyMaxEdgeFraction: .15, donkeySpacingTolerance: .02,
  resources: {
    treeCount: 2550, groveCount: 64, groveSpacing: 1750, groveRadius: [340, 680],
    timberRiverWeight: 2.4, timberHillWeight: .65,
    quarryCount: 72, quarrySpacing: 2100, quarryHillWeight: 2.5, quarryDryWeight: 1.1,
    starterForestDistance: 1550, starterStoneDistance: 1450, frontierRiverOffset: 800,
  },
};

load("logic.js");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function entityByZone(state, rotation) {
  var court = VB.getCourtState(state, rotation);
  var byZone = {};
  court.entities.forEach(function (entity) {
    byZone[entity.zone] = entity;
  });
  return byZone;
}

function rolesByName(state, rotation) {
  return VB.getCourtState(state, rotation).entities.map(function (entity) {
    return entity.role;
  });
}

// Rotation maps
assert(VB.OFFENSE_META["5-1"].slots.length === 7, "5-1 has 7 slots");
assert(VB.OFFENSE_META["6-2"].slots.length === 9, "6-2 has 9 assignable slots");

var expected51 = {
  1: { 1: "S1", 2: "OH1", 3: "MB1", 4: "RS1", 5: "OH2", 6: "MB2" },
  2: { 1: "OH1", 2: "MB1", 3: "RS1", 4: "OH2", 5: "MB2", 6: "S1" },
  3: { 1: "MB1", 2: "RS1", 3: "OH2", 4: "MB2", 5: "S1", 6: "OH1" },
  4: { 1: "RS1", 2: "OH2", 3: "MB2", 4: "S1", 5: "OH1", 6: "MB1" },
  5: { 1: "OH2", 2: "MB2", 3: "S1", 4: "OH1", 5: "MB1", 6: "RS1" },
  6: { 1: "MB2", 2: "S1", 3: "OH1", 4: "MB1", 5: "RS1", 6: "OH2" },
};
for (var r = 1; r <= 6; r += 1) {
  for (var z = 1; z <= 6; z += 1) {
    assert(
      VB.ROTATIONS["5-1"][r][z] === expected51[r][z],
      "5-1 rotation map r" + r + " z" + z
    );
  }
}

var expected62 = {
  1: { 1: "S1", 2: "OH1", 3: "MB1", 4: "RS1", 5: "OH2", 6: "MB2" },
  2: { 1: "OH1", 2: "MB1", 3: "RS1", 4: "OH2", 5: "MB2", 6: "S1" },
  3: { 1: "MB1", 2: "RS1", 3: "OH2", 4: "MB2", 5: "S1", 6: "OH1" },
  4: { 1: "S2", 2: "OH2", 3: "MB2", 4: "RS2", 5: "OH1", 6: "MB1" },
  5: { 1: "OH2", 2: "MB2", 3: "RS2", 4: "OH1", 5: "MB1", 6: "S2" },
  6: { 1: "MB2", 2: "RS2", 3: "OH1", 4: "MB1", 5: "S2", 6: "OH2" },
};
for (var r62 = 1; r62 <= 6; r62 += 1) {
  for (var z62 = 1; z62 <= 6; z62 += 1) {
    assert(
      VB.ROTATIONS["6-2"][r62][z62] === expected62[r62][z62],
      "6-2 rotation map r" + r62 + " z" + z62
    );
  }
}

assert(
  VB.ROTATIONS["6-2"][1][4] === "RS1" &&
    VB.ROTATIONS["6-2"][1][1] === "S1",
  "6-2 rotation 1 uses S1/RS1 pair"
);
assert(
  VB.ROTATIONS["6-2"][4][4] === "RS2" &&
    VB.ROTATIONS["6-2"][4][1] === "S2",
  "6-2 rotation 4 uses S2/RS2 pair"
);

var demo = VB.createDemoState();

// Every rotation / phase / offense should produce six unique court entities.
["5-1", "6-2"].forEach(function (offense) {
  demo.offense = offense;
  for (var rotation = 1; rotation <= 6; rotation += 1) {
    VB.PHASES.forEach(function (phase) {
      demo.rotation = rotation;
      demo.phase = phase;
      var court = VB.getCourtState(demo, rotation);
      assert(
        court.entities.length === 6,
        offense + " r" + rotation + " " + phase + " has 6 entities"
      );
      var seen = {};
      court.entities.forEach(function (entity) {
        assert(
          !seen[entity.role],
          offense + " r" + rotation + " " + phase + " duplicate role " + entity.role
        );
        seen[entity.role] = true;
        assert(entity.x >= 0 && entity.x <= 1, "x in range");
        var maxY = phase === "service" ? 1.1 : 1;
        assert(entity.y >= 0 && entity.y <= maxY, "y in range");
      });

      if (offense === "6-2") {
        assert(
          !(seen.S1 && seen.S2),
          "6-2 r" + rotation + " " + phase + " has only one setter"
        );
        assert(
          !(seen.RS1 && seen.RS2),
          "6-2 r" + rotation + " " + phase + " has only one right side"
        );
        if (seen.S1) {
          assert(seen.RS1, "6-2 S1 is paired with RS1");
        }
        if (seen.S2) {
          assert(seen.RS2, "6-2 S2 is paired with RS2");
        }
      }
    });
  }
});

// Both serve-receive options must produce a full, legal six-player court.
["5-1", "6-2"].forEach(function (offense) {
  demo.offense = offense;
  for (var option = 1; option <= 2; option += 1) {
    demo.receiveOption = option;
    for (var optionRotation = 1; optionRotation <= 6; optionRotation += 1) {
      demo.rotation = optionRotation;
      demo.phase = "receive";
      var optionCourt = VB.getCourtState(demo, optionRotation);
      assert(
        optionCourt.receiveOption === option,
        offense + " option " + option + " r" + optionRotation + " reports option"
      );
      assert(
        optionCourt.entities.length === 6,
        offense + " option " + option + " r" + optionRotation + " has 6 entities"
      );
      optionCourt.entities.forEach(function (entity) {
        assert(entity.x >= 0 && entity.x <= 1, "option x in range");
        assert(entity.y >= 0 && entity.y <= 1, "option y in range");
      });
    }
  }
});
demo.receiveOption = 1;

// Option 1 and Option 2 are different formations on 5-1 rotation 1.
demo.offense = "5-1";
demo.rotation = 1;
demo.phase = "receive";
demo.receiveOption = 1;
var optionOneR1 = entityByZone(demo, 1);
demo.receiveOption = 2;
var optionTwoR1 = entityByZone(demo, 1);
assert(
  optionOneR1[1].x !== optionTwoR1[1].x ||
    optionOneR1[1].y !== optionTwoR1[1].y,
  "option 1 and option 2 differ for 5-1 R1 setter"
);
assert(
  optionTwoR1[1].role === "S1" &&
    Math.abs(optionTwoR1[1].x - 0.94) < 0.001 &&
    Math.abs(optionTwoR1[1].y - 0.85) < 0.001,
  "5-1 R1 option 2 setter is deep right"
);
assert(
  optionTwoR1[4].role === "RS1" &&
    Math.abs(optionTwoR1[4].x - 0.09) < 0.001 &&
    Math.abs(optionTwoR1[4].y - 0.38) < 0.001,
  "5-1 R1 option 2 opposite stays front-left"
);
assert(
  optionOneR1[4].role === "RS1" &&
    optionOneR1[4].y > 0.55,
  "5-1 R1 option 1 opposite pulls back to pass"
);

// 6-2 option 2 repeats the alternate shapes for the second pair.
demo.offense = "6-2";
demo.rotation = 4;
demo.receiveOption = 2;
var optionTwo62R4 = entityByZone(demo, 4);
assert(
  optionTwo62R4[1].role === "S2" && optionTwo62R4[1].y > 0.8,
  "6-2 R4 option 2 setter S2 is deep right"
);
assert(
  optionTwo62R4[4].role === "RS2" && optionTwo62R4[4].y < 0.5,
  "6-2 R4 option 2 opposite RS2 stays front"
);

// 6-2 R6 option 2: OH1 is the front-row outside and must be closer to the
// net than back-row OH2; S2 sits to the left of OH2 in the back row.
demo.offense = "6-2";
demo.rotation = 6;
demo.phase = "receive";
demo.receiveOption = 2;
var optionTwo62R6 = entityByZone(demo, 6);
assert(
  optionTwo62R6[3].role === "OH1" && optionTwo62R6[6].role === "OH2",
  "6-2 R6 option 2 zones 3/6 are OH1/OH2"
);
assert(
  optionTwo62R6[3].y < optionTwo62R6[6].y,
  "6-2 R6 option 2 OH1 is closer to the net than OH2"
);
assert(
  optionTwo62R6[3].x < optionTwo62R6[6].x,
  "6-2 R6 option 2 OH1 is left of OH2"
);
assert(
  optionTwo62R6[5].role === "S2" &&
    optionTwo62R6[5].x < optionTwo62R6[6].x,
  "6-2 R6 option 2 S2 stays left of OH2"
);

// Rotation 3 option 2 uses the same OH swap for both offenses. OH2 is the
// front-row outside; OH1 is the back-row outside; S1 stays left of OH1.
["5-1", "6-2"].forEach(function (offense) {
  demo.offense = offense;
  demo.rotation = 3;
  demo.phase = "receive";
  demo.receiveOption = 2;
  var optionTwoR3 = entityByZone(demo, 3);
  assert(
    optionTwoR3[3].role === "OH2" && optionTwoR3[6].role === "OH1",
    offense + " R3 option 2 zones 3/6 are OH2/OH1"
  );
  assert(
    optionTwoR3[3].y < optionTwoR3[6].y,
    offense + " R3 option 2 front-row OH2 is closer to the net than OH1"
  );
  assert(
    optionTwoR3[3].x < optionTwoR3[6].x,
    offense + " R3 option 2 OH2 is left of OH1"
  );
  assert(
    optionTwoR3[5].role === "S1" &&
      optionTwoR3[5].x < optionTwoR3[6].x,
    offense + " R3 option 2 S1 stays left of OH1"
  );
});

// The selected receive option survives persistence and older saves default to 1.
var optionRestored = VB.validateState(
  JSON.parse(JSON.stringify(VB.createDemoState()))
);
optionRestored.receiveOption = 2;
assert(
  VB.validateState(JSON.parse(JSON.stringify(optionRestored))).receiveOption === 2,
  "receive option survives persistence"
);
assert(
  VB.validateState({ receiveOption: "2" }).receiveOption === 2,
  "string receive option is accepted"
);
assert(
  VB.validateState({ receiveOption: 7 }).receiveOption === 1,
  "invalid receive option falls back to 1"
);
assert(
  VB.createDefaultState().receiveOption === 1,
  "default receive option is 1"
);
demo.receiveOption = 1;

// Every formation must respect the seven overlap relationships: left-to-right
// order within each row, and front-to-back order in each column.
function assertOverlapRules(court, label) {
  var byZone = {};
  court.entities.forEach(function (entity) {
    byZone[entity.zone] = entity;
  });
  [1, 2, 3, 4, 5, 6].forEach(function (zone) {
    assert(byZone[zone], label + " has a player in zone " + zone);
  });
  assert(byZone[4].x < byZone[3].x, label + " front 4 is left of 3");
  assert(byZone[3].x < byZone[2].x, label + " front 3 is left of 2");
  assert(byZone[5].x < byZone[6].x, label + " back 5 is left of 6");
  assert(byZone[6].x < byZone[1].x, label + " back 6 is left of 1");
  assert(byZone[4].y < byZone[5].y, label + " front 4 is in front of 5");
  assert(byZone[3].y < byZone[6].y, label + " front 3 is in front of 6");
  assert(byZone[2].y < byZone[1].y, label + " front 2 is in front of 1");
}

["5-1", "6-2"].forEach(function (offense) {
  demo.offense = offense;
  for (var option = 1; option <= 2; option += 1) {
    demo.receiveOption = option;
    VB.PHASES.forEach(function (phase) {
      demo.phase = phase;
      for (var rotation = 1; rotation <= 6; rotation += 1) {
        assertOverlapRules(
          VB.getCourtState(demo, rotation),
          offense + " r" + rotation + " opt" + option + " " + phase
        );
      }
    });
  }
});
demo.receiveOption = 1;

// 6-2 substitution pair rotations.
demo.offense = "6-2";
demo.phase = "home";

var pair1Roles = rolesByName(demo, 1);
assert(pair1Roles.indexOf("S1") !== -1, "6-2 R1 has S1");
assert(pair1Roles.indexOf("RS1") !== -1, "6-2 R1 has RS1");
assert(pair1Roles.indexOf("S2") === -1, "6-2 R1 does not have S2");
assert(pair1Roles.indexOf("RS2") === -1, "6-2 R1 does not have RS2");

var pair4Roles = rolesByName(demo, 4);
assert(pair4Roles.indexOf("S2") !== -1, "6-2 R4 has S2");
assert(pair4Roles.indexOf("RS2") !== -1, "6-2 R4 has RS2");
assert(pair4Roles.indexOf("S1") === -1, "6-2 R4 does not have S1");
assert(pair4Roles.indexOf("RS1") === -1, "6-2 R4 does not have RS1");

var setter1 = VB.getSetterInfo("6-2", VB.ROTATIONS["6-2"][1]);
assert(setter1.primaryRole === "S1", "6-2 R1 setter is S1");
assert(setter1.zone === 1, "6-2 R1 setter zone is 1");
assert(setter1.frontRole === "RS1", "6-2 R1 front role is RS1");

var setter4 = VB.getSetterInfo("6-2", VB.ROTATIONS["6-2"][4]);
assert(setter4.primaryRole === "S2", "6-2 R4 setter is S2");
assert(setter4.zone === 1, "6-2 R4 setter zone is 1");
assert(setter4.frontRole === "RS2", "6-2 R4 front role is RS2");

// 6-2 active pair notes reflect the pair on court and the waiting Sub 6-2 pair.
demo.rotation = 1;
demo.phase = "home";
var notes1 = VB.getCourtState(demo, 1).notes.join(" ");
assert(
  notes1.indexOf("S1 sets from the back row") !== -1 &&
    notes1.indexOf("RS1 plays the front row") !== -1,
  "6-2 R1 notes describe S1 back row / RS1 front row"
);
assert(
  notes1.indexOf("Sub 6-2 brings in S2 and RS2") !== -1,
  "6-2 R1 notes point to the waiting S2/RS2 pair"
);

demo.rotation = 4;
var notes4 = VB.getCourtState(demo, 4).notes.join(" ");
assert(
  notes4.indexOf("S2 sets from the back row") !== -1 &&
    notes4.indexOf("RS2 plays the front row") !== -1,
  "6-2 R4 notes describe S2 back row / RS2 front row"
);
assert(
  notes4.indexOf("Sub 6-2 brings in S1 and RS1") !== -1,
  "6-2 R4 notes point to the waiting S1/RS1 pair"
);

// 6-2 pair overrides: holding S1/RS1 into rotation 4 puts S1 in the front row
// and RS1 in the back row; bringing S2/RS2 in at rotation 1 puts S2 back row.
var heldR4 = VB.getCourtState(demo, 4, null, 1, true);
var heldR4ByZone = {};
heldR4.entities.forEach(function (entity) {
  heldR4ByZone[entity.zone] = entity;
});
assert(
  heldR4ByZone[4].role === "S1" && heldR4ByZone[1].role === "RS1",
  "6-2 pair 1 held at R4 puts S1 front row zone 4 and RS1 back row zone 1"
);
assert(
  heldR4ByZone[4].zone >= 4 && heldR4ByZone[1].zone <= 3,
  "6-2 held pair 1 keeps front/back rows correct"
);
assert(
  heldR4.setter.isFront === true && heldR4.setter.primaryRole === "S1",
  "6-2 held pair 1 reports a front-row setter"
);
assert(
  heldR4.notes
    .join(" ")
    .indexOf("S1 is in the front row; RS1 is in the back row") !== -1,
  "6-2 held pair 1 notes report S1 front row"
);
assert(
  heldR4.notes.join(" ").indexOf("Sub 6-2 brings in S2 and RS2") !== -1,
  "6-2 held pair 1 notes still point to S2/RS2"
);

var earlyR1 = VB.getCourtState(demo, 1, null, 2, true);
var earlyR1ByZone = {};
earlyR1.entities.forEach(function (entity) {
  earlyR1ByZone[entity.zone] = entity;
});
assert(
  earlyR1ByZone[1].role === "S2" && earlyR1ByZone[4].role === "RS2",
  "6-2 pair 2 at R1 puts S2 back row zone 1 and RS2 front row zone 4"
);
assert(
  earlyR1.setter.primaryRole === "S2" && earlyR1.setter.isFront === false,
  "6-2 pair 2 at R1 sets from the back row"
);

// A pair keeps its orientation across rotations while rotating.
var pair2R4 = VB.getRotationSlots("6-2", 4, 2);
assert(
  pair2R4[1] === "S2" && pair2R4[4] === "RS2",
  "pair 2 default at R4 puts S2 back row / RS2 front row"
);
var pair1R4 = VB.getRotationSlots("6-2", 4, 1);
assert(
  pair1R4[4] === "S1" && pair1R4[1] === "RS1",
  "pair 1 default at R4 holds S1 front row / RS1 back row"
);
var pair2R1 = VB.getRotationSlots("6-2", 1, 2, true);
assert(
  pair2R1[1] === "S2" && pair2R1[4] === "RS2",
  "pair 2 with setter-in-A at R1 puts S2 back row"
);

// Active/waiting slot helpers for the 6-2 lineup card.
var activePair1 = VB.getActiveSlots("6-2", 1);
var waitingPair1 = VB.getWaitingSlots("6-2", 1);
assert(
  activePair1.length === 7 &&
    activePair1.indexOf("S1") !== -1 &&
    activePair1.indexOf("RS1") !== -1 &&
    activePair1.indexOf("S2") === -1 &&
    activePair1.indexOf("RS2") === -1,
  "6-2 pair 1 active slots are the seven S1/RS1 players"
);
assert(
  waitingPair1.length === 2 &&
    waitingPair1[0] === "S2" &&
    waitingPair1[1] === "RS2",
  "6-2 pair 1 waiting slots are S2/RS2"
);
assert(
  VB.getWaitingSlots("6-2", 2).join(",") === "S1,RS1",
  "6-2 pair 2 waiting slots are S1/RS1"
);
assert(
  VB.getActiveSlots("6-2", 2).indexOf("S2") !== -1 &&
    VB.getActiveSlots("6-2", 2).indexOf("S1") === -1,
  "6-2 pair 2 active slots use S2/RS2"
);
assert(
  VB.getActiveSlots("5-1", 1).length === 7,
  "5-1 active slots stay the seven roster slots"
);

// Demo 6-2 lineup assigns all nine roles.
demo.offense = "6-2";
assert(VB.countFilled(demo) === 9, "demo 6-2 has 9 assigned roles");

// Persistence round trip keeps the expanded 6-2 lineup intact.
var restored = VB.validateState(JSON.parse(JSON.stringify(VB.createDemoState())));
restored.offense = "6-2";
assert(VB.countFilled(restored) === 9, "restored 6-2 keeps 9 assigned roles");
var restored62 = VB.getActiveLineup(restored);
var demo62 = VB.getLineups(VB.createDemoState(), "6-2")[0];
["OH1", "OH2", "MB1", "MB2", "S1", "S2", "RS1", "RS2", "L"].forEach(
  function (slot) {
    assert(
      restored62.assignments[slot] === demo62.assignments[slot],
      "restored 6-2 slot " + slot
    );
  }
);

// Libero: 5-1 rotation 1 back MB is MB2 in zone 6.
demo.offense = "5-1";
demo.rotation = 1;
demo.phase = "home";
var r1 = entityByZone(demo, 1);
assert(
  r1[6].displayRole === "L" && r1[6].isLibero,
  "R1 home libero in for MB2"
);
assert(r1[6].subFor === "MB2", "R1 libero subFor MB2");
assert(r1[6].player.name === "Sam", "R1 libero is Sam");

demo.phase = "receive";
r1 = entityByZone(demo, 1);
assert(
  r1[6].displayRole === "L" && r1[6].isLibero,
  "R1 receive libero in for MB2"
);

// Libero cannot serve: 5-1 rotation 3 back MB is MB1 in zone 1.
demo.rotation = 3;
demo.phase = "home";
var r3 = entityByZone(demo, 3);
assert(
  r3[1].displayRole === "MB1" && !r3[1].isLibero,
  "R3 home shows MB1, not libero"
);
assert(r3[1].isServer === true, "R3 home server is MB1");
assert(r3[1].player.name === "Zoe", "R3 serving MB1 is Zoe");

demo.phase = "receive";
r3 = entityByZone(demo, 3);
assert(
  r3[1].displayRole === "L" && r3[1].isLibero,
  "R3 receive libero in for MB1"
);

// 6-2 libero: R1 back MB is MB2; R4 back MB is MB1.
demo.offense = "6-2";
demo.rotation = 1;
demo.phase = "receive";
var l62r1 = entityByZone(demo, 1);
assert(
  l62r1[6].displayRole === "L" && l62r1[6].subFor === "MB2",
  "6-2 R1 libero in for MB2"
);
demo.rotation = 4;
var l62r4 = entityByZone(demo, 4);
assert(
  l62r4[6].displayRole === "L" && l62r4[6].subFor === "MB1",
  "6-2 R4 libero in for MB1"
);

// Service formation: the zone-1 player stands behind the baseline, everyone
// else holds her base spot. The MB serves when she is in zone 1; otherwise the
// libero replaces the back-row MB.
["5-1", "6-2"].forEach(function (offense) {
  demo.offense = offense;
  demo.phase = "service";
  for (var rotation = 1; rotation <= 6; rotation += 1) {
    demo.rotation = rotation;
    var court = VB.getCourtState(demo, rotation);
    var byZone = entityByZone(demo, rotation);
    var label = offense + " R" + rotation + " service";

    assert(byZone[1].isServer, label + " zone 1 is the server");
    assert(byZone[1].y > 1, label + " server stands behind the baseline");
    [5, 6].forEach(function (zone) {
      assert(
        Math.abs(byZone[zone].x - VB.BASE_COORDS[zone].x) < 0.001 &&
          Math.abs(byZone[zone].y - VB.BASE_COORDS[zone].y) < 0.001,
        label + " back-row zone " + zone + " holds the base spot"
      );
    });

    var frontMB = court.entities.filter(function (entity) {
      return (
        entity.zone >= 2 &&
        entity.zone <= 4 &&
        entity.role.indexOf("MB") === 0
      );
    })[0];
    assert(frontMB, label + " has a front-row middle");
    assert(
      Math.abs(frontMB.x - 0.5) < 0.001,
      label + " front-row MB is centered"
    );

    [4, 3, 2].forEach(function (zone) {
      var offset = frontMB.zone - zone;
      var expectedX = [0.2, 0.35, 0.5, 0.65, 0.8][offset + 2];
      assert(
        Math.abs(byZone[zone].x - expectedX) < 0.001,
        label + " zone " + zone + " uses service slot " + expectedX
      );
      assert(
        Math.abs(byZone[zone].y - VB.BASE_COORDS[zone].y) < 0.001,
        label + " zone " + zone + " keeps its base depth"
      );
    });
    assert(
      byZone[4].x < byZone[3].x && byZone[3].x < byZone[2].x,
      label + " front row keeps left-to-right overlap order"
    );

    var liberos = court.entities.filter(function (entity) {
      return entity.isLibero;
    });
    if (byZone[1].role.indexOf("MB") === 0) {
      assert(liberos.length === 0, label + " MB serves without the libero");
      assert(
        byZone[1].displayRole === byZone[1].role,
        label + " serving MB is on the court"
      );
    } else {
      assert(liberos.length === 1, label + " libero replaces the back MB");
      assert(
        liberos[0].subFor.indexOf("MB") === 0,
        label + " libero is in for a middle"
      );
    }
  }
});

// Front-row examples from the requested service shape. The MB is centered,
// with the other two staggered toward the middle.
demo.offense = "6-2";
demo.phase = "service";
demo.rotation = 1;
var service62R1 = entityByZone(demo, 1);
assert(
  service62R1[4].role === "RS1" &&
    Math.abs(service62R1[4].x - 0.35) < 0.001 &&
    service62R1[3].role === "MB1" &&
    Math.abs(service62R1[3].x - 0.5) < 0.001 &&
    service62R1[2].role === "OH1" &&
    Math.abs(service62R1[2].x - 0.65) < 0.001,
  "6-2 R1 service is RS1-MB1-OH1 compressed around center"
);

demo.rotation = 6;
var service62R6 = entityByZone(demo, 6);
assert(
  service62R6[4].role === "MB1" &&
    Math.abs(service62R6[4].x - 0.5) < 0.001 &&
    service62R6[3].role === "OH1" &&
    Math.abs(service62R6[3].x - 0.65) < 0.001 &&
    service62R6[2].role === "RS2" &&
    Math.abs(service62R6[2].x - 0.8) < 0.001,
  "6-2 R6 service is MB1-OH1-RS2 staggered from center"
);

// Service order follows the reference sheet's Serve column. 5-1 and 6-2 only
// differ at rotation 4 (RS1 serves in the 5-1, S2 in the 6-2).
var expectedServiceOrder = {
  "5-1": ["S1", "OH1", "MB1", "RS1", "OH2", "MB2"],
  "6-2": ["S1", "OH1", "MB1", "S2", "OH2", "MB2"],
};
["5-1", "6-2"].forEach(function (offense) {
  demo.offense = offense;
  demo.phase = "service";
  for (var rotation = 1; rotation <= 6; rotation += 1) {
    demo.rotation = rotation;
    assert(
      entityByZone(demo, rotation)[1].role ===
        expectedServiceOrder[offense][rotation - 1],
      offense + " R" + rotation + " service server order"
    );
  }
});

// Home keeps the server inside the court in zone 1.
demo.offense = "5-1";
demo.rotation = 1;
demo.phase = "home";
var homeR1 = entityByZone(demo, 1);
assert(homeR1[1].isServer, "home marks the zone-1 server");
assert(homeR1[1].y <= 1, "home server stays inside the court");

// 6-2 service pairs.
demo.offense = "6-2";
demo.phase = "service";
demo.rotation = 1;
var s62r1 = rolesByName(demo, 1);
assert(s62r1.indexOf("S1") !== -1, "6-2 R1 service includes setter S1");
assert(s62r1.indexOf("RS1") !== -1, "6-2 R1 service includes RS1");
assert(s62r1.indexOf("S2") === -1, "6-2 R1 service has no S2");
assert(s62r1.indexOf("RS2") === -1, "6-2 R1 service has no RS2");

demo.rotation = 4;
var s62r4 = rolesByName(demo, 4);
assert(s62r4.indexOf("S2") !== -1, "6-2 R4 service includes setter S2");
assert(s62r4.indexOf("RS2") !== -1, "6-2 R4 service includes RS2");
assert(s62r4.indexOf("S1") === -1, "6-2 R4 service has no S1");
assert(s62r4.indexOf("RS1") === -1, "6-2 R4 service has no RS1");

// 6-2 rotation 3 and 6 are the MB serving rotations.
["3", "6"].forEach(function (rotationKey) {
  demo.rotation = Number(rotationKey);
  var byZone = entityByZone(demo, Number(rotationKey));
  assert(
    byZone[1].role.indexOf("MB") === 0 && byZone[1].isServer,
    "6-2 R" + rotationKey + " middle serves"
  );
});

// Primary action sequence without Home:
// Service -> same-rotation Receive -> next rotation Service.
var a1 = VB.getPrimaryAction(1, "home");
assert(
  a1.nextPhase === "service" && a1.nextRotation === 1,
  "home -> service same rotation"
);
var a1s = VB.getPrimaryAction(1, "service");
assert(
  a1s.nextPhase === "receive" && a1s.nextRotation === 1,
  "service r1 -> receive r1"
);
var a2 = VB.getPrimaryAction(1, "receive");
assert(
  a2.nextPhase === "service" && a2.nextRotation === 2,
  "receive r1 -> service r2"
);
var a3 = VB.getPrimaryAction(6, "receive");
assert(
  a3.nextPhase === "service" &&
    a3.nextRotation === 1 &&
    a3.label === "Back to rotation 1",
  "receive r6 -> service r1"
);
var a4 = VB.getPrimaryAction(6, "service");
assert(
  a4.nextPhase === "receive" && a4.nextRotation === 6,
  "service r6 -> receive r6"
);

// Primary action sequence with Home:
// Home -> Service -> Receive -> next rotation Home -> Service -> Receive.
var h1 = VB.getPrimaryAction(1, "home", true);
assert(
  h1.nextPhase === "service" && h1.nextRotation === 1,
  "home -> service same rotation when Home is included"
);
var h1s = VB.getPrimaryAction(1, "service", true);
assert(
  h1s.nextPhase === "receive" && h1s.nextRotation === 1,
  "service r1 -> receive r1 when Home is included"
);
var h2 = VB.getPrimaryAction(1, "receive", true);
assert(
  h2.nextPhase === "home" && h2.nextRotation === 2 &&
    h2.sub === "Rotation 2 home",
  "receive r1 -> home r2 when Home is included"
);
var h3 = VB.getPrimaryAction(6, "receive", true);
assert(
  h3.nextPhase === "home" && h3.nextRotation === 1 &&
    h3.label === "Back to rotation 1" &&
    h3.sub === "Rotation 1 home",
  "receive r6 -> home r1 when Home is included"
);
var h4 = VB.getPrimaryAction(2, "home", true);
assert(
  h4.nextPhase === "service" && h4.nextRotation === 2,
  "home r2 -> service r2 when Home is included"
);
assert(
  VB.getPrimaryAction(2, "receive").nextPhase === "service",
  "Home is skipped by default"
);

// Home-in-Next preference defaults off and survives validation.
assert(
  VB.createDefaultState().showHomeInNext === false,
  "default Next flow skips Home"
);
assert(
  VB.createDemoState().showHomeInNext === false,
  "demo Next flow skips Home"
);
assert(
  VB.validateState({ showHomeInNext: true }).showHomeInNext === true,
  "showHomeInNext true survives validation"
);
assert(
  VB.validateState({ showHomeInNext: false }).showHomeInNext === false,
  "showHomeInNext false survives validation"
);
assert(
  VB.validateState({}).showHomeInNext === false,
  "missing showHomeInNext defaults to false"
);
assert(
  VB.validateState({ showHomeInNext: "yes" }).showHomeInNext === false,
  "non-boolean showHomeInNext defaults to false"
);

// Validation drops unknown players and invalid slots.
var bad = VB.validateState({
  offense: "6-2",
  rotation: 9,
  phase: "nope",
  players: [{ id: "a", name: "A", number: "1" }],
  lineups: {
    "6-2": [
      {
        id: "test",
        name: "Test",
        assignments: { OH1: "a", OH2: "missing", RS2: "a", NOPE: "a" },
      },
    ],
  },
});
assert(bad.rotation === 1, "invalid rotation clamped");
assert(bad.phase === "home", "invalid phase reset");
assert(
  VB.validateState({ phase: "serve" }).phase === "home",
  "legacy serve phase maps to home"
);
assert(
  VB.validateState({ phase: "defense" }).phase === "service",
  "legacy defense phase maps to service"
);
var bad62 = VB.getActiveLineup(bad);
assert(bad62.assignments.OH1 === "a", "valid lineup kept");
assert(!bad62.assignments.OH2, "missing player removed");
assert(!bad62.assignments.NOPE, "invalid slot removed");
assert(
  bad62.assignments.RS2 === undefined,
  "duplicate player removed from second slot"
);

// Multiple named lineups per offense.
var multi = VB.createDefaultState();
assert(Array.isArray(multi.lineups["5-1"]), "default 5-1 lineups are a list");
assert(Array.isArray(multi.lineups["6-2"]), "default 6-2 lineups are a list");
assert(
  multi.lineups["5-1"].length === 1 && multi.lineups["6-2"].length === 1,
  "default has one lineup per offense"
);
assert(
  VB.getActiveLineup(multi) === multi.lineups["5-1"][0],
  "default active lineup is the first 5-1 lineup"
);

var twoLineups = VB.validateState({
  offense: "5-1",
  players: [
    { id: "a", name: "A", number: "1" },
    { id: "b", name: "B", number: "2" },
  ],
  lineups: {
    "5-1": [
      { id: "starters", name: "Starters", assignments: { OH1: "a", OH2: "b" } },
      { id: "bench", name: "Bench", assignments: { OH1: "b" } },
    ],
    "6-2": [
      { id: "sixtwo", name: "Six-two", assignments: { S1: "a", S2: "b" } },
    ],
  },
  activeLineupIds: { "5-1": "bench", "6-2": "sixtwo" },
});
assert(
  VB.getActiveLineup(twoLineups).name === "Bench",
  "active named lineup restored"
);
assert(VB.countFilled(twoLineups) === 1, "count uses the active lineup");
twoLineups.offense = "6-2";
assert(
  VB.getActiveLineup(twoLineups).name === "Six-two",
  "offense switch restores that offense's active lineup"
);
assert(VB.countFilled(twoLineups) === 2, "count follows the offense switch");

// Slot-map lineup formats are intentionally not migrated.
var legacy = VB.validateState({
  offense: "6-2",
  players: [
    { id: "a", name: "A", number: "1" },
    { id: "b", name: "B", number: "2" },
  ],
  lineups: {
    "5-1": { OH1: "a" },
    "6-2": { OH1: "b" },
  },
});
assert(
  Array.isArray(legacy.lineups["5-1"]) && legacy.lineups["5-1"].length === 1,
  "slot-map format gets a fresh default lineup group"
);
assert(
  VB.getActiveLineup(legacy).assignments.OH1 === undefined,
  "slot-map assignments are not migrated"
);

// Missing or invalid lineups fall back safely.
var noLineups = VB.validateState({ lineups: { "5-1": [], "6-2": "nope" } });
assert(
  noLineups.lineups["5-1"].length === 1 &&
    noLineups.lineups["6-2"].length === 1,
  "empty lineup groups get a default"
);
var badActive = VB.validateState({
  players: [{ id: "a", name: "A", number: "1" }],
  lineups: {
    "5-1": [{ id: "one", name: "One", assignments: { OH1: "a" } }],
  },
  activeLineupIds: { "5-1": "missing" },
});
assert(
  VB.getActiveLineup(badActive).id === "one",
  "invalid active lineup falls back to the first"
);

// Multiple lineups survive a persistence round trip.
var multiRestored = VB.validateState(JSON.parse(JSON.stringify(twoLineups)));
assert(
  VB.getLineups(multiRestored, "5-1").length === 2,
  "two 5-1 lineups survive persistence"
);
assert(
  VB.getLineups(multiRestored, "6-2").length === 1,
  "6-2 lineup survives persistence"
);

// Temporary assignment overrides render on the court without mutating the
// saved lineup.
var overrideState = VB.createDemoState();
overrideState.offense = "5-1";
var savedOh1 = VB.getActiveLineup(overrideState).assignments.OH1;
var overrideCourt = VB.getCourtState(overrideState, 1, { OH1: "demo-10" });
var overriddenOh1 = overrideCourt.entities.filter(function (entity) {
  return entity.role === "OH1";
})[0];
assert(
  overriddenOh1 && overriddenOh1.player.id === "demo-10",
  "temporary override appears on the court"
);
assert(
  VB.getActiveLineup(overrideState).assignments.OH1 === savedOh1,
  "temporary override leaves the saved lineup unchanged"
);
var clearedCourt = VB.getCourtState(overrideState, 1, { OH1: "" });
var clearedOh1 = clearedCourt.entities.filter(function (entity) {
  return entity.role === "OH1";
})[0];
assert(clearedOh1 && !clearedOh1.player, "empty override clears the slot");
assert(
  VB.getCourtState(overrideState, 1).entities.filter(function (entity) {
    return entity.role === "OH1";
  })[0].player.id === savedOh1,
  "the base court is unaffected by override calls"
);

print("logic tests passed");

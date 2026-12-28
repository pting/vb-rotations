/* Volleyball rotation logic — no DOM dependencies.
 * Rotations, serve-receive layouts, service formations, and libero
 * substitutions.
 */
var VB = (function () {
  "use strict";

  var PHASES = ["home", "receive", "service"];

  var PHASE_META = {
    home: {
      id: "home",
      label: "Home",
      short: "Home",
      description:
        "Logical rotation positions. Check where each player lines up before the serve.",
    },
    receive: {
      id: "receive",
      label: "Serve receive",
      short: "Receive",
      description:
        "Legal starting spots for serve receive. The setter releases after the serve.",
    },
    service: {
      id: "service",
      label: "Service",
      short: "Service",
      description:
        "Serving formation. The zone-1 player serves from behind the baseline.",
    },
  };

  // Older URLs and saved states used "serve" and "defense".
  function normalizePhase(value) {
    if (value === "serve") {
      return "home";
    }
    if (value === "defense") {
      return "service";
    }
    return PHASES.indexOf(value) !== -1 ? value : "home";
  }

  var ROLE_META = {
    OH1: {
      label: "OH1",
      group: "OH",
      color: "#2563eb",
      name: "Outside hitter 1",
      shortName: "Outside 1",
    },
    OH2: {
      label: "OH2",
      group: "OH",
      color: "#2563eb",
      name: "Outside hitter 2",
      shortName: "Outside 2",
    },
    MB1: {
      label: "MB1",
      group: "MB",
      color: "#047857",
      name: "Middle blocker 1",
      shortName: "Middle 1",
    },
    MB2: {
      label: "MB2",
      group: "MB",
      color: "#047857",
      name: "Middle blocker 2",
      shortName: "Middle 2",
    },
    S1: {
      label: "S1",
      group: "S",
      color: "#dc2626",
      name: "Setter 1",
      shortName: "Setter 1",
    },
    S2: {
      label: "S2",
      group: "S",
      color: "#dc2626",
      name: "Setter 2",
      shortName: "Setter 2",
    },
    RS1: {
      label: "RS1",
      group: "RS",
      color: "#7c3aed",
      name: "Right side / opposite 1",
      shortName: "Opposite 1",
    },
    RS2: {
      label: "RS2",
      group: "RS",
      color: "#7c3aed",
      name: "Right side / opposite 2",
      shortName: "Opposite 2",
    },
    L: {
      label: "L",
      group: "L",
      color: "#b45309",
      name: "Libero",
      shortName: "Libero",
    },
  };

  var OFFENSE_META = {
    "5-1": {
      id: "5-1",
      label: "5-1",
      slots: ["OH1", "OH2", "MB1", "MB2", "S1", "RS1", "L"],
      description:
        "One setter and one opposite. The setter runs the offense in all six rotations.",
      lineupNote:
        "Assign 2 outsides, 2 middles, your setter, your opposite, and a libero.",
    },
    "6-2": {
      id: "6-2",
      label: "6-2",
      slots: [
        "OH1",
        "OH2",
        "MB1",
        "MB2",
        "S1",
        "S2",
        "RS1",
        "RS2",
        "L",
      ],
      description:
        "Two setter/right-side pairs. Seven players are active at a time while the other setter and right side wait for Sub 6-2.",
      lineupNote:
        "Assign 2 outsides, 2 middles, both setters, both right sides, and a libero. Seven are active at a time; the other setter/opposite pair waits for Sub 6-2.",
    },
  };

  // ---------------------------------------------------------------------------
  // Rotation generation
  // ---------------------------------------------------------------------------

  function isFrontZone(zone) {
    return zone === 2 || zone === 3 || zone === 4;
  }

  function isBackZone(zone) {
    return zone === 1 || zone === 5 || zone === 6;
  }

  function nextZone(zone) {
    return zone === 1 ? 6 : zone - 1;
  }

  function rotateMap(map) {
    var out = {};
    for (var zone = 1; zone <= 6; zone += 1) {
      out[nextZone(zone)] = map[zone];
    }
    return out;
  }

  function buildRotations(base) {
    var rotations = { 1: base };
    for (var r = 2; r <= 6; r += 1) {
      rotations[r] = rotateMap(rotations[r - 1]);
    }
    return rotations;
  }

  var ROTATIONS = {
    "5-1": buildRotations({
      1: "S1",
      2: "OH1",
      3: "MB1",
      4: "RS1",
      5: "OH2",
      6: "MB2",
    }),
    "6-2": (function () {
      // Two setter/right-side pairs. The setter plays the back row while the
      // paired right side plays the front row. At rotations 1 and 4 the pairs
      // substitute: the incoming setter takes the outgoing RS's back-row spot,
      // and the incoming RS takes the outgoing setter's front-row spot.
      var first = {
        1: "S1",
        2: "OH1",
        3: "MB1",
        4: "RS1",
        5: "OH2",
        6: "MB2",
      };
      var second = {
        1: "S2",
        2: "OH2",
        3: "MB2",
        4: "RS2",
        5: "OH1",
        6: "MB1",
      };
      return {
        1: first,
        2: rotateMap(first),
        3: rotateMap(rotateMap(first)),
        4: second,
        5: rotateMap(second),
        6: rotateMap(rotateMap(second)),
      };
    })(),
  };

  // ---------------------------------------------------------------------------
  // 6-2 active pair helpers
  // ---------------------------------------------------------------------------

  function normalizeRotation(rotation) {
    var value = Math.floor(Number(rotation));
    return value >= 1 && value <= 6 ? value : 1;
  }

  function resolvePair(rotation, pair) {
    if (pair === 1 || pair === 2) {
      return pair;
    }
    return normalizeRotation(rotation) >= 4 ? 2 : 1;
  }

  function getPairInfo(pair) {
    var value = pair === 2 ? 2 : 1;
    return {
      pair: value,
      setter: value === 2 ? "S2" : "S1",
      opposite: value === 2 ? "RS2" : "RS1",
    };
  }

  // Returns the six on-court role tokens for an offense/rotation. In the 6-2
  // the active pair is placed into the two setter/opposite positions from the
  // base rotation. setterInA controls which of those two positional slots is
  // occupied by the setter (the incoming setter takes the back-row slot).
  function getRotationSlots(offense, rotation, pair, setterInA) {
    var r = normalizeRotation(rotation);
    var base = ROTATIONS["5-1"][r];
    if (offense !== "6-2") {
      return base;
    }
    var resolvedPair = resolvePair(r, pair);
    var inA =
      typeof setterInA === "boolean"
        ? setterInA
        : resolvedPair === 1;
    var info = getPairInfo(resolvedPair);
    var out = {};
    for (var zone = 1; zone <= 6; zone += 1) {
      var role = base[zone];
      if (role === "S1") {
        out[zone] = inA ? info.setter : info.opposite;
      } else if (role === "RS1") {
        out[zone] = inA ? info.opposite : info.setter;
      } else {
        out[zone] = role;
      }
    }
    return out;
  }

  function getActiveSlots(offense, pair) {
    if (offense !== "6-2") {
      return OFFENSE_META["5-1"].slots.slice();
    }
    var info = getPairInfo(pair);
    return ["OH1", "OH2", "MB1", "MB2", info.setter, info.opposite, "L"];
  }

  function getWaitingSlots(offense, pair) {
    if (offense !== "6-2") {
      return [];
    }
    var info = getPairInfo(pair === 2 ? 1 : 2);
    return [info.setter, info.opposite];
  }

  // ---------------------------------------------------------------------------
  // Court coordinates (normalized: x 0..1 left-to-right, y 0..1 net-to-backline)
  // ---------------------------------------------------------------------------

  var BASE_COORDS = {
    1: { x: 0.83, y: 0.7 },
    2: { x: 0.83, y: 0.3 },
    3: { x: 0.5, y: 0.3 },
    4: { x: 0.17, y: 0.3 },
    5: { x: 0.17, y: 0.7 },
    6: { x: 0.5, y: 0.7 },
  };

  // Serve-receive patterns. Coordinates are keyed by the player's starting zone.
  var PATTERN_1 = {
    // Setter starts in zone 1. Setter releases to the right front; the
    // front-left player pulls back to pass.
    1: { x: 0.86, y: 0.33 },
    2: { x: 0.68, y: 0.22 },
    3: { x: 0.32, y: 0.24 },
    4: { x: 0.15, y: 0.7 },
    5: { x: 0.45, y: 0.71 },
    6: { x: 0.72, y: 0.71 },
  };

  var PATTERN_2 = {
    // Setter starts in zone 6. Setter stacks forward and releases to the net;
    // the front-left player drops back to pass. The front-left passer stays
    // slightly closer to the net than the back-row libero behind her.
    1: { x: 0.72, y: 0.71 },
    2: { x: 0.76, y: 0.22 },
    3: { x: 0.42, y: 0.21 },
    4: { x: 0.17, y: 0.69 },
    5: { x: 0.46, y: 0.73 },
    6: { x: 0.56, y: 0.37 },
  };

  var PATTERN_3 = {
    // Setter starts in zone 5. Setter hides near the left sideline, then crosses;
    // the front-right player pulls back to pass.
    1: { x: 0.52, y: 0.71 },
    2: { x: 0.72, y: 0.7 },
    3: { x: 0.44, y: 0.21 },
    4: { x: 0.12, y: 0.2 },
    5: { x: 0.2, y: 0.38 },
    6: { x: 0.36, y: 0.71 },
  };

  var FRONT_4 = {
    // 5-1: setter is front row in zone 4 and stays at the net.
    1: { x: 0.74, y: 0.71 },
    2: { x: 0.7, y: 0.22 },
    3: { x: 0.34, y: 0.22 },
    4: { x: 0.16, y: 0.22 },
    5: { x: 0.2, y: 0.71 },
    6: { x: 0.5, y: 0.71 },
  };

  var FRONT_3 = {
    // 5-1: setter is front row in zone 3 and stays at the net.
    1: { x: 0.78, y: 0.71 },
    2: { x: 0.58, y: 0.22 },
    3: { x: 0.44, y: 0.27 },
    4: { x: 0.2, y: 0.22 },
    5: { x: 0.3, y: 0.71 },
    6: { x: 0.56, y: 0.71 },
  };

  var FRONT_2 = {
    // 5-1: setter is front row in zone 2 and stays at the net.
    1: { x: 0.75, y: 0.71 },
    2: { x: 0.64, y: 0.26 },
    3: { x: 0.38, y: 0.22 },
    4: { x: 0.16, y: 0.2 },
    5: { x: 0.25, y: 0.71 },
    6: { x: 0.5, y: 0.71 },
  };

  var RECEIVE = {
    "5-1": {
      1: PATTERN_1,
      2: PATTERN_2,
      3: PATTERN_3,
      4: FRONT_4,
      5: FRONT_3,
      6: FRONT_2,
    },
    "6-2": {
      // In a 6-2 the setting setter is always in the back row, so the same
      // three patterns repeat around the rotation.
      1: PATTERN_1,
      2: PATTERN_2,
      3: PATTERN_3,
      4: PATTERN_1,
      5: PATTERN_2,
      6: PATTERN_3,
    },
  };

  // Alternative serve-receive formations from the same reference sheets.
  // Coordinates are keyed by the player's starting zone, exactly like RECEIVE.
  var RECEIVE_OPTION_2 = {
    "5-1": {
      1: {
        1: { x: 0.94, y: 0.85 },
        2: { x: 0.78, y: 0.67 },
        3: { x: 0.58, y: 0.35 },
        4: { x: 0.09, y: 0.38 },
        5: { x: 0.21, y: 0.74 },
        6: { x: 0.49, y: 0.7 },
      },
      2: {
        1: { x: 0.78, y: 0.75 },
        2: { x: 0.9, y: 0.33 },
        3: { x: 0.52, y: 0.13 },
        4: { x: 0.24, y: 0.73 },
        5: { x: 0.51, y: 0.77 },
        6: { x: 0.6, y: 0.3 },
      },
      3: {
        1: { x: 0.83, y: 0.72 },
        2: { x: 0.89, y: 0.28 },
        // OH2 is the front-row outside here. She moves to the left passing
        // spot and must stay closer to the net than back-row OH1.
        3: { x: 0.26, y: 0.67 },
        4: { x: 0.14, y: 0.13 },
        5: { x: 0.43, y: 0.34 },
        6: { x: 0.54, y: 0.75 },
      },
      4: {
        1: { x: 0.8, y: 0.67 },
        2: { x: 0.76, y: 0.18 },
        3: { x: 0.35, y: 0.23 },
        4: { x: 0.29, y: 0.09 },
        5: { x: 0.23, y: 0.71 },
        6: { x: 0.52, y: 0.69 },
      },
      5: {
        1: { x: 0.76, y: 0.74 },
        2: { x: 0.81, y: 0.22 },
        3: { x: 0.65, y: 0.11 },
        4: { x: 0.3, y: 0.24 },
        5: { x: 0.26, y: 0.73 },
        6: { x: 0.54, y: 0.7 },
      },
      6: {
        1: { x: 0.78, y: 0.76 },
        2: { x: 0.73, y: 0.16 },
        3: { x: 0.53, y: 0.33 },
        4: { x: 0.27, y: 0.31 },
        5: { x: 0.24, y: 0.76 },
        6: { x: 0.5, y: 0.76 },
      },
    },
    "6-2": {
      // The 6-2 reference repeats the same three receive shapes for both
      // setter/opposite pairs, so rotations 4-6 mirror rotations 1-3.
      1: {
        1: { x: 0.93, y: 0.85 },
        2: { x: 0.77, y: 0.67 },
        3: { x: 0.57, y: 0.35 },
        4: { x: 0.08, y: 0.38 },
        5: { x: 0.21, y: 0.74 },
        6: { x: 0.48, y: 0.7 },
      },
      2: {
        1: { x: 0.76, y: 0.72 },
        2: { x: 0.88, y: 0.3 },
        3: { x: 0.47, y: 0.1 },
        4: { x: 0.22, y: 0.71 },
        5: { x: 0.49, y: 0.75 },
        6: { x: 0.59, y: 0.27 },
      },
      3: {
        1: { x: 0.79, y: 0.69 },
        2: { x: 0.86, y: 0.25 },
        // OH2 is the front-row outside here. She moves to the left passing
        // spot and must stay closer to the net than back-row OH1.
        3: { x: 0.22, y: 0.67 },
        4: { x: 0.11, y: 0.1 },
        5: { x: 0.39, y: 0.32 },
        6: { x: 0.5, y: 0.75 },
      },
      4: {
        1: { x: 0.93, y: 0.89 },
        2: { x: 0.77, y: 0.7 },
        3: { x: 0.57, y: 0.39 },
        4: { x: 0.08, y: 0.42 },
        5: { x: 0.21, y: 0.78 },
        6: { x: 0.48, y: 0.74 },
      },
      5: {
        1: { x: 0.76, y: 0.77 },
        2: { x: 0.88, y: 0.34 },
        3: { x: 0.5, y: 0.13 },
        4: { x: 0.22, y: 0.75 },
        5: { x: 0.49, y: 0.78 },
        6: { x: 0.59, y: 0.3 },
      },
      6: {
        1: { x: 0.79, y: 0.74 },
        2: { x: 0.86, y: 0.29 },
        // OH1 is the front-row outside, so she must stay closer to the net
        // than the back-row OH2. S2 shifts right to stay left of OH2.
        3: { x: 0.24, y: 0.67 },
        4: { x: 0.11, y: 0.14 },
        5: { x: 0.41, y: 0.34 },
        6: { x: 0.52, y: 0.75 },
      },
    },
  };

  function getReceivePattern(state, rotation) {
    var table = state.receiveOption === 2 ? RECEIVE_OPTION_2 : RECEIVE;
    return table[state.offense][rotation];
  }

  // The server starts just behind the baseline when her team is serving.
  var SERVER_COORDS = { x: 0.84, y: 1.02 };

  // Service front row is compressed toward the middle: the middle blocker
  // always takes the center slot, and the other two stagger around her while
  // keeping their rotational left-to-right order.
  var SERVICE_FRONT_X = [0.2, 0.35, 0.5, 0.65, 0.8];

  // ---------------------------------------------------------------------------
  // Small helpers
  // ---------------------------------------------------------------------------

  function cloneMap(map) {
    var out = {};
    for (var key in map) {
      if (Object.prototype.hasOwnProperty.call(map, key)) {
        out[key] = map[key];
      }
    }
    return out;
  }

  function zoneOfRole(slots, role) {
    for (var zone = 1; zone <= 6; zone += 1) {
      if (slots[zone] === role) {
        return zone;
      }
    }
    return null;
  }

  function findRoles(slots, prefix) {
    var found = [];
    for (var zone = 1; zone <= 6; zone += 1) {
      if (slots[zone].indexOf(prefix) === 0) {
        found.push({ zone: zone, role: slots[zone] });
      }
    }
    return found;
  }

  function getSetterInfo(offense, slots) {
    if (offense === "5-1") {
      var zone = zoneOfRole(slots, "S1");
      var front = isFrontZone(zone);
      return {
        primaryRole: "S1",
        zone: zone,
        isFront: front,
        frontRole: front ? "S1" : "RS1",
        backRole: front ? "RS1" : "S1",
        frontZone: front ? zone : zoneOfRole(slots, "RS1"),
        backZone: front ? zoneOfRole(slots, "RS1") : zone,
      };
    }

    var s1Zone = zoneOfRole(slots, "S1");
    var s2Zone = zoneOfRole(slots, "S2");
    var setterRole = s1Zone !== null ? "S1" : "S2";
    var setterZone = s1Zone !== null ? s1Zone : s2Zone;
    var rs1Zone = zoneOfRole(slots, "RS1");
    var rs2Zone = zoneOfRole(slots, "RS2");
    var oppositeRole = rs1Zone !== null ? "RS1" : "RS2";
    var oppositeZone = rs1Zone !== null ? rs1Zone : rs2Zone;
    var setterFront = isFrontZone(setterZone);
    return {
      primaryRole: setterRole,
      zone: setterZone,
      isFront: setterFront,
      frontRole: setterFront ? setterRole : oppositeRole,
      backRole: setterFront ? oppositeRole : setterRole,
      frontZone: setterFront ? setterZone : oppositeZone,
      backZone: setterFront ? oppositeZone : setterZone,
    };
  }

  function getMBInfo(slots) {
    var mbs = findRoles(slots, "MB");
    var front = null;
    var back = null;
    for (var i = 0; i < mbs.length; i += 1) {
      if (isFrontZone(mbs[i].zone)) {
        front = mbs[i];
      } else {
        back = mbs[i];
      }
    }
    return { front: front, back: back };
  }

  function getOHInfo(slots) {
    var ohs = findRoles(slots, "OH");
    var front = null;
    var back = null;
    for (var i = 0; i < ohs.length; i += 1) {
      if (isFrontZone(ohs[i].zone)) {
        front = ohs[i];
      } else {
        back = ohs[i];
      }
    }
    return { front: front, back: back };
  }

  function findPlayer(state, id) {
    if (!id) {
      return null;
    }
    var players = state.players || [];
    for (var i = 0; i < players.length; i += 1) {
      if (players[i].id === id) {
        return players[i];
      }
    }
    return null;
  }

  function makeLineupId() {
    return (
      "lineup-" +
      Date.now().toString(36) +
      "-" +
      Math.random().toString(36).slice(2, 8)
    );
  }

  function getLineups(state, offense) {
    var groups = state.lineups || {};
    var group = groups[offense || state.offense];
    return Array.isArray(group) ? group : [];
  }

  function getActiveLineup(state) {
    var group = getLineups(state);
    var activeIds = state.activeLineupIds || {};
    var activeId = activeIds[state.offense];
    for (var i = 0; i < group.length; i += 1) {
      if (group[i].id === activeId) {
        return group[i];
      }
    }
    return group[0] || null;
  }

  function activeAssignments(state) {
    var lineup = getActiveLineup(state);
    return lineup ? lineup.assignments : {};
  }

  function slotPlayer(state, slot) {
    var assignments = activeAssignments(state);
    return findPlayer(state, assignments[slot]);
  }

  function displayRole(role) {
    return role;
  }

  function entityLabel(entity) {
    if (!entity) {
      return "—";
    }
    if (entity.player && entity.player.name) {
      return entity.displayRole + " (" + entity.player.name + ")";
    }
    return entity.displayRole;
  }

  // ---------------------------------------------------------------------------
  // Court state
  // ---------------------------------------------------------------------------

  function buildLiberoInfo(state, slots, phase) {
    var backMB = getMBInfo(slots).back;
    var player = slotPlayer(state, "L");
    // The middle blocker serves when she rotates through zone 1. On every
    // other rotation the libero replaces the back-row middle.
    var servingMB =
      (phase === "home" || phase === "service") && backMB.zone === 1;
    return {
      player: player,
      backMB: backMB,
      active: Boolean(player) && !servingMB,
      servingMB: servingMB,
    };
  }

  function buildRotationEntities(state, rotation, phase, pair, setterInA) {
    var slots = getRotationSlots(state.offense, rotation, pair, setterInA);
    var lib = buildLiberoInfo(state, slots, phase);
    var receive = getReceivePattern(state, rotation);
    var mbInfo = getMBInfo(slots);
    var frontMBZone = mbInfo.front ? mbInfo.front.zone : null;
    var entities = [];

    for (var zone = 1; zone <= 6; zone += 1) {
      var role = slots[zone];
      var player = null;
      var shownRole = role;
      var libero = false;
      var subFor = null;

      if (lib.active && role === lib.backMB.role) {
        player = lib.player;
        shownRole = "L";
        libero = true;
        subFor = role;
      } else {
        player = slotPlayer(state, role);
      }

      var pos;
      if (phase === "receive") {
        pos = receive[zone];
      } else if (phase === "service" && zone === 1) {
        pos = SERVER_COORDS;
      } else if (
        phase === "service" &&
        zone >= 2 &&
        zone <= 4 &&
        frontMBZone !== null
      ) {
        pos = {
          x: SERVICE_FRONT_X[frontMBZone - zone + 2],
          y: BASE_COORDS[zone].y,
        };
      } else {
        pos = BASE_COORDS[zone];
      }

      entities.push({
        zone: zone,
        role: role,
        player: player,
        displayRole: displayRole(shownRole),
        isLibero: libero,
        subFor: subFor,
        x: pos.x,
        y: pos.y,
        isServer: (phase === "home" || phase === "service") && zone === 1,
        phase: phase,
      });
    }

    return entities;
  }

  function sixTwoPairNotes(setter) {
    var activePair = setter.primaryRole === "S2" ? 2 : 1;
    var incoming = getPairInfo(activePair === 2 ? 1 : 2);
    var notes = [];
    if (setter.isFront) {
      notes.push(
        "6-2: " +
          setter.primaryRole +
          " is in the front row; " +
          setter.backRole +
          " is in the back row."
      );
    } else {
      notes.push(
        "6-2 pair: " +
          setter.primaryRole +
          " sets from the back row; " +
          setter.frontRole +
          " plays the front row."
      );
    }
    notes.push(
      "Sub 6-2 brings in " +
        incoming.setter +
        " and " +
        incoming.opposite +
        "."
    );
    return notes;
  }

  function buildNotes(state, rotation, entities, pair, setterInA) {
    var slots = getRotationSlots(state.offense, rotation, pair, setterInA);
    var setter = getSetterInfo(state.offense, slots);
    var mb = getMBInfo(slots);
    var lib = buildLiberoInfo(state, slots, state.phase);
    var notes = [];

    if (state.phase === "home") {
      notes.push(
        "Home rotation: the six logical positions for this rotation."
      );

      var server = null;
      for (var i = 0; i < entities.length; i += 1) {
        if (entities[i].isServer) {
          server = entities[i];
        }
      }
      if (server) {
        notes.push(entityLabel(server) + " serves from zone 1.");
      }
      if (state.offense === "6-2") {
        sixTwoPairNotes(setter).forEach(function (note) {
          notes.push(note);
        });
      }
      if (lib.servingMB) {
        notes.push(
          mb.back.role + " serves; the libero returns after the serve."
        );
      } else if (lib.player) {
        notes.push("L is in for " + mb.back.role + " in the back row.");
      } else {
        notes.push(
          "No libero assigned — " + mb.back.role + " is playing the back row."
        );
      }
    } else if (state.phase === "receive") {
      notes.push("Serve-receive option " + (state.receiveOption === 2 ? 2 : 1) + ".");
      if (setter.isFront) {
        notes.push(
          "The setter is front row and stays near the net; the back row passes."
        );
      } else {
        notes.push(
          "Legal serve-receive starting spots. The setter releases after the serve."
        );
      }
      if (state.offense === "6-2") {
        sixTwoPairNotes(setter).forEach(function (note) {
          notes.push(note);
        });
      }

      var passers = entities
        .filter(function (entity) {
          return entity.y > 0.55;
        })
        .map(function (entity) {
          return entity.displayRole;
        });
      if (passers.length) {
        notes.push("Passing line: " + passers.join(" · ") + ".");
      }

      if (lib.player) {
        notes.push("L is in for " + mb.back.role + " in the back row.");
      } else {
        notes.push(
          "No libero assigned — " + mb.back.role + " is playing the back row."
        );
      }
    } else {
      var serviceServer = null;
      for (var s = 0; s < entities.length; s += 1) {
        if (entities[s].isServer) {
          serviceServer = entities[s];
        }
      }
      if (serviceServer) {
        notes.push(
          entityLabel(serviceServer) + " serves from behind the baseline."
        );
      }
      notes.push("Players hold these positions until the serve is contacted.");
      if (state.offense === "6-2") {
        sixTwoPairNotes(setter).forEach(function (note) {
          notes.push(note);
        });
      }
      if (lib.servingMB) {
        notes.push(
          mb.back.role + " serves; the libero returns after the serve."
        );
      } else if (lib.player) {
        notes.push("L is in for " + mb.back.role + " in the back row.");
      } else {
        notes.push(
          "No libero assigned — " + mb.back.role + " is playing the back row."
        );
      }
    }

    return notes;
  }

  function stateWithAssignments(state, overrides) {
    var lineup = getActiveLineup(state);
    if (!lineup || !overrides) {
      return state;
    }
    var assignments = {};
    Object.keys(lineup.assignments).forEach(function (slot) {
      assignments[slot] = lineup.assignments[slot];
    });
    Object.keys(overrides).forEach(function (slot) {
      if (overrides[slot]) {
        assignments[slot] = overrides[slot];
      } else {
        delete assignments[slot];
      }
    });

    var next = {};
    Object.keys(state).forEach(function (key) {
      next[key] = state[key];
    });
    var groups = {};
    Object.keys(state.lineups).forEach(function (offense) {
      groups[offense] = state.lineups[offense].map(function (entry) {
        if (entry.id !== lineup.id) {
          return entry;
        }
        return {
          id: entry.id,
          name: entry.name,
          assignments: assignments,
        };
      });
    });
    next.lineups = groups;
    return next;
  }

  function getCourtState(
    state,
    rotationOverride,
    assignmentsOverride,
    pairOverride,
    setterInAOverride
  ) {
    if (assignmentsOverride) {
      state = stateWithAssignments(state, assignmentsOverride);
    }
    var rotation = normalizeRotation(rotationOverride || state.rotation);
    var pair =
      state.offense === "6-2"
        ? resolvePair(rotation, pairOverride)
        : 1;
    var setterInA =
      state.offense === "6-2" ? setterInAOverride : undefined;
    var slots = getRotationSlots(state.offense, rotation, pair, setterInA);
    var setter = getSetterInfo(state.offense, slots);
    var mb = getMBInfo(slots);
    var oh = getOHInfo(slots);
    var lib = buildLiberoInfo(state, slots, state.phase);
    var entities = buildRotationEntities(
      state,
      rotation,
      state.phase,
      pair,
      setterInA
    );
    var notes = buildNotes(state, rotation, entities, pair, setterInA);

    var subtitle;
    if (state.offense === "5-1") {
      subtitle =
        "Setter S1 · zone " +
        setter.zone +
        (setter.isFront ? " · front row" : " · back row");
    } else {
      subtitle =
        "Setter " +
        setter.primaryRole +
        " · zone " +
        setter.zone +
        (setter.isFront
          ? " · front row"
          : " · " + setter.frontRole + " front row");
    }
    if (state.phase === "receive") {
      subtitle += " · Option " + (state.receiveOption === 2 ? 2 : 1);
    }

    return {
      rotation: rotation,
      phase: state.phase,
      receiveOption: state.receiveOption === 2 ? 2 : 1,
      offense: state.offense,
      pair: pair,
      teamName: state.teamName,
      slots: slots,
      setter: setter,
      mb: mb,
      oh: oh,
      libero: lib,
      entities: entities,
      notes: notes,
      title: "Rotation " + rotation,
      subtitle: subtitle,
      phaseLabel: PHASE_META[state.phase].label,
      passers: entities
        .filter(function (entity) {
          return entity.y > 0.55;
        })
        .map(function (entity) {
          return entity.displayRole;
        }),
    };
  }

  function getPrimaryAction(rotation, phase, showHomeInNext) {
    // Two Next flows:
    // - Service -> Serve receive -> next rotation Service (default)
    // - Home -> Service -> Serve receive -> next rotation Home
    // From Home, Next always continues to that rotation's Service.
    if (phase === "home") {
      return {
        label: "Show service",
        sub: "Rotation " + rotation + " · serving formation",
        nextPhase: "service",
        nextRotation: rotation,
      };
    }

    if (phase === "service") {
      return {
        label: "Show serve receive",
        sub: "Rotation " + rotation + " · same rotation",
        nextPhase: "receive",
        nextRotation: rotation,
      };
    }

    var next = rotation === 6 ? 1 : rotation + 1;
    var nextPhase = showHomeInNext === true ? "home" : "service";
    return {
      label: next === 1 ? "Back to rotation 1" : "Next rotation · " + next,
      sub: "Rotation " + next + (nextPhase === "home" ? " home" : " service"),
      nextPhase: nextPhase,
      nextRotation: next,
    };
  }

  // ---------------------------------------------------------------------------
  // Persistence helpers
  // ---------------------------------------------------------------------------

  function createDefaultState() {
    var fiveOne = {
      id: makeLineupId(),
      name: "5-1 lineup",
      assignments: {},
    };
    var sixTwo = {
      id: makeLineupId(),
      name: "6-2 lineup",
      assignments: {},
    };
    var activeLineupIds = {};
    activeLineupIds["5-1"] = fiveOne.id;
    activeLineupIds["6-2"] = sixTwo.id;

    return {
      version: 1,
      teamName: "",
      offense: "5-1",
      players: [],
      lineups: { "5-1": [fiveOne], "6-2": [sixTwo] },
      activeLineupIds: activeLineupIds,
      rotation: 1,
      phase: "home",
      receiveOption: 1,
      view: "board",
      showOverlap: true,
      showHomeInNext: false,
    };
  }

  function createDemoState() {
    var players = [
      { id: "demo-1", name: "Ava", number: "4" },
      { id: "demo-2", name: "Maya", number: "7" },
      { id: "demo-3", name: "Zoe", number: "12" },
      { id: "demo-4", name: "Nia", number: "15" },
      { id: "demo-5", name: "Ella", number: "2" },
      { id: "demo-6", name: "Grace", number: "8" },
      { id: "demo-7", name: "Lily", number: "11" },
      { id: "demo-8", name: "Sam", number: "3" },
      { id: "demo-9", name: "Jordan", number: "6" },
      { id: "demo-10", name: "Priya", number: "9" },
    ];

    var fiveOneStarters = {
      OH1: "demo-1",
      OH2: "demo-2",
      MB1: "demo-3",
      MB2: "demo-4",
      S1: "demo-5",
      RS1: "demo-7",
      L: "demo-8",
    };
    var fiveOneAlternate = {
      OH1: "demo-7",
      OH2: "demo-10",
      MB1: "demo-3",
      MB2: "demo-4",
      S1: "demo-6",
      RS1: "demo-9",
      L: "demo-8",
    };
    var sixTwoStarters = {
      OH1: "demo-1",
      OH2: "demo-2",
      MB1: "demo-3",
      MB2: "demo-4",
      S1: "demo-5",
      S2: "demo-6",
      RS1: "demo-7",
      RS2: "demo-9",
      L: "demo-8",
    };
    var starters = {
      id: makeLineupId(),
      name: "Starting six",
      assignments: fiveOneStarters,
    };
    var alternate = {
      id: makeLineupId(),
      name: "Alternate six",
      assignments: fiveOneAlternate,
    };
    var twoSetter = {
      id: makeLineupId(),
      name: "Two-setter six",
      assignments: sixTwoStarters,
    };
    var activeLineupIds = {};
    activeLineupIds["5-1"] = starters.id;
    activeLineupIds["6-2"] = twoSetter.id;

    return {
      version: 1,
      teamName: "Sample team",
      offense: "5-1",
      players: players,
      lineups: {
        "5-1": [starters, alternate],
        "6-2": [twoSetter],
      },
      activeLineupIds: activeLineupIds,
      rotation: 1,
      phase: "home",
      receiveOption: 1,
      view: "board",
      showOverlap: true,
      showHomeInNext: false,
    };
  }

  function isPlainObject(value) {
    return Boolean(value) && typeof value === "object" && !Array.isArray(value);
  }

  function validateState(raw) {
    var base = createDefaultState();
    if (!isPlainObject(raw)) {
      return base;
    }

    var state = cloneMap(base);
    state.version = 1;
    state.teamName =
      typeof raw.teamName === "string" ? raw.teamName.slice(0, 40) : "";
    state.offense = raw.offense === "6-2" ? "6-2" : "5-1";
    state.rotation =
      Number(raw.rotation) >= 1 && Number(raw.rotation) <= 6
        ? Number(raw.rotation)
        : 1;
    state.phase = normalizePhase(raw.phase);
    state.receiveOption = Number(raw.receiveOption) === 2 ? 2 : 1;
    state.view = raw.view === "grid" ? "grid" : "board";
    state.showOverlap = raw.showOverlap !== false;
    state.showHomeInNext = raw.showHomeInNext === true;

    var players = [];
    var validPlayerIds = {};
    if (Array.isArray(raw.players)) {
      raw.players.forEach(function (player) {
        if (!isPlainObject(player)) {
          return;
        }
        var id = typeof player.id === "string" ? player.id : "";
        var name = typeof player.name === "string" ? player.name.trim() : "";
        var number =
          typeof player.number === "string" ? player.number.trim() : "";
        if (!id || !name || validPlayerIds[id]) {
          return;
        }
        validPlayerIds[id] = true;
        players.push({
          id: id,
          name: name.slice(0, 24),
          number: number.slice(0, 3),
        });
      });
    }
    state.players = players;

    state.lineups = { "5-1": [], "6-2": [] };
    state.activeLineupIds = {};

    var rawLineups = isPlainObject(raw.lineups) ? raw.lineups : {};
    var rawActiveIds = isPlainObject(raw.activeLineupIds)
      ? raw.activeLineupIds
      : {};
    var allSlots = [];
    var seenSlot = {};
    ["5-1", "6-2"].forEach(function (offense) {
      OFFENSE_META[offense].slots.forEach(function (slot) {
        if (!seenSlot[slot]) {
          seenSlot[slot] = true;
          allSlots.push(slot);
        }
      });
    });

    ["5-1", "6-2"].forEach(function (offense) {
      var source = rawLineups[offense];
      // Saved lineups are always arrays of { id, name, assignments }. Older
      // slot-map formats are intentionally unsupported.
      var entries = Array.isArray(source) ? source : [];

      var seenIds = {};
      entries.forEach(function (entry, index) {
        if (!isPlainObject(entry)) {
          return;
        }
        var id =
          typeof entry.id === "string" && entry.id ? entry.id : makeLineupId();
        if (seenIds[id]) {
          id = makeLineupId();
        }
        seenIds[id] = true;

        var name =
          typeof entry.name === "string" ? entry.name.trim().slice(0, 32) : "";
        if (!name) {
          name =
            offense +
            " lineup" +
            (entries.length > 1 ? " " + (index + 1) : "");
        }

        var rawAssignments = isPlainObject(entry.assignments)
          ? entry.assignments
          : {};
        var assignments = {};
        var used = {};
        allSlots.forEach(function (slot) {
          var id = rawAssignments[slot];
          if (typeof id === "string" && validPlayerIds[id] && !used[id]) {
            assignments[slot] = id;
            used[id] = true;
          }
        });

        state.lineups[offense].push({
          id: id,
          name: name,
          assignments: assignments,
        });
      });

      if (!state.lineups[offense].length) {
        state.lineups[offense].push({
          id: makeLineupId(),
          name: offense + " lineup",
          assignments: {},
        });
      }

      var wanted = rawActiveIds[offense];
      var activeId = null;
      for (var i = 0; i < state.lineups[offense].length; i += 1) {
        if (state.lineups[offense][i].id === wanted) {
          activeId = wanted;
          break;
        }
      }
      if (!activeId) {
        activeId = state.lineups[offense][0].id;
      }
      state.activeLineupIds[offense] = activeId;
    });

    return state;
  }

  function countFilled(state) {
    var assignments = activeAssignments(state);
    var count = 0;
    OFFENSE_META[state.offense].slots.forEach(function (slot) {
      if (assignments[slot]) {
        count += 1;
      }
    });
    return count;
  }

  // Exports
  return {
    PHASES: PHASES,
    PHASE_META: PHASE_META,
    ROLE_META: ROLE_META,
    OFFENSE_META: OFFENSE_META,
    ROTATIONS: ROTATIONS,
    getRotationSlots: getRotationSlots,
    getPairInfo: getPairInfo,
    getActiveSlots: getActiveSlots,
    getWaitingSlots: getWaitingSlots,
    BASE_COORDS: BASE_COORDS,
    SERVER_COORDS: SERVER_COORDS,
    RECEIVE: RECEIVE,
    RECEIVE_OPTION_2: RECEIVE_OPTION_2,
    normalizePhase: normalizePhase,
    isFrontZone: isFrontZone,
    isBackZone: isBackZone,
    zoneOfRole: zoneOfRole,
    getSetterInfo: getSetterInfo,
    getMBInfo: getMBInfo,
    getOHInfo: getOHInfo,
    getCourtState: getCourtState,
    getPrimaryAction: getPrimaryAction,
    getLineups: getLineups,
    getActiveLineup: getActiveLineup,
    activeAssignments: activeAssignments,
    createDefaultState: createDefaultState,
    createDemoState: createDemoState,
    validateState: validateState,
    countFilled: countFilled,
  };
})();

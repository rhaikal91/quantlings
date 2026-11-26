/**
 * Program IDL in camelCase format in order to be used in JS/TS.
 *
 * Note that this is only a type helper and is not the actual IDL. The original
 * IDL can be found at `target/idl/quantlings.json`.
 */
export type Quantlings = {
  "address": "Lpv4K8Yb6EqKd5dFqF6dwnbNvGSqiceqPLLe3NYDc45",
  "metadata": {
    "name": "quantlings",
    "version": "0.1.0",
    "spec": "0.1.0",
    "description": "Created with Anchor"
  },
  "instructions": [
    {
      "name": "breed",
      "docs": [
        "Breed two of your creatures. The child's genome is decided by VRF."
      ],
      "discriminator": [
        215,
        166,
        48,
        89,
        209,
        205,
        125,
        11
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "parentA",
          "writable": true
        },
        {
          "name": "parentB",
          "writable": true
        },
        {
          "name": "child",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  117,
                  114,
                  101
                ]
              },
              {
                "kind": "arg",
                "path": "childId"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "oracleQueue",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "programIdentity",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  100,
                  101,
                  110,
                  116,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "vrfProgram",
          "address": "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"
        },
        {
          "name": "slotHashes",
          "address": "SysvarS1otHashes111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "childId",
          "type": "u64"
        },
        {
          "name": "clientSeed",
          "type": "u8"
        }
      ]
    },
    {
      "name": "breedCallback",
      "docs": [
        "VRF callback: crossover of the two parents plus mutation."
      ],
      "discriminator": [
        240,
        22,
        217,
        222,
        231,
        120,
        122,
        50
      ],
      "accounts": [
        {
          "name": "vrfProgramIdentity",
          "signer": true,
          "address": "4ck1i5Uo9QfhCsrFgfNjUEFpdG2QXfTLJXVKMiV5s97S"
        },
        {
          "name": "child",
          "writable": true
        },
        {
          "name": "parentA"
        },
        {
          "name": "parentB"
        }
      ],
      "args": [
        {
          "name": "randomness",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "buyCreature",
      "discriminator": [
        158,
        201,
        199,
        105,
        246,
        141,
        116,
        212
      ],
      "accounts": [
        {
          "name": "buyer",
          "writable": true,
          "signer": true
        },
        {
          "name": "creature",
          "writable": true
        },
        {
          "name": "seller",
          "writable": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "expectedPrice",
          "type": "u64"
        }
      ]
    },
    {
      "name": "cancelRace",
      "docs": [
        "Creator cancels a race that has not started. Remaining accounts: one",
        "owner wallet per racer, in line-up order."
      ],
      "discriminator": [
        223,
        214,
        232,
        232,
        43,
        15,
        165,
        234
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "claimBet",
      "docs": [
        "Collect a bet after settlement (or a refund if the race was cancelled",
        "or nobody backed the winner). Anyone may trigger it; funds only ever go",
        "to the bettor."
      ],
      "discriminator": [
        60,
        61,
        185,
        215,
        180,
        119,
        174,
        126
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "bettor",
          "writable": true
        },
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ]
          }
        },
        {
          "name": "bet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "race"
              },
              {
                "kind": "account",
                "path": "bettor"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "closeRace",
      "docs": [
        "Reclaim the rent of a finished race once every bet has been claimed."
      ],
      "discriminator": [
        43,
        141,
        231,
        200,
        195,
        209,
        100,
        140
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "createRace",
      "discriminator": [
        233,
        107,
        148,
        159,
        241,
        155,
        226,
        54
      ],
      "accounts": [
        {
          "name": "creator",
          "writable": true,
          "signer": true
        },
        {
          "name": "race",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  114,
                  97,
                  99,
                  101
                ]
              },
              {
                "kind": "arg",
                "path": "id"
              }
            ]
          }
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "id",
          "type": "u64"
        },
        {
          "name": "lazerId",
          "type": "u32"
        },
        {
          "name": "totalTicks",
          "type": "u16"
        },
        {
          "name": "tickMs",
          "type": "u16"
        },
        {
          "name": "minTickSlots",
          "type": "u16"
        },
        {
          "name": "leverage",
          "type": "u16"
        },
        {
          "name": "feeNano",
          "type": "u32"
        },
        {
          "name": "entryFee",
          "type": "u64"
        },
        {
          "name": "maxRacers",
          "type": "u8"
        }
      ]
    },
    {
      "name": "delegateRace",
      "docs": [
        "Hand the race state to the rollup. Joining and betting stop here."
      ],
      "discriminator": [
        143,
        209,
        21,
        239,
        142,
        60,
        93,
        209
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "bufferRace",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                5,
                20,
                54,
                121,
                10,
                77,
                205,
                145,
                241,
                250,
                186,
                104,
                137,
                15,
                86,
                209,
                229,
                249,
                179,
                137,
                166,
                145,
                189,
                16,
                118,
                35,
                125,
                3,
                83,
                46,
                219,
                142
              ]
            }
          }
        },
        {
          "name": "delegationRecordRace",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "delegationMetadataRace",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  105,
                  111,
                  110,
                  45,
                  109,
                  101,
                  116,
                  97,
                  100,
                  97,
                  116,
                  97
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ],
            "program": {
              "kind": "account",
              "path": "delegationProgram"
            }
          }
        },
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "validator",
          "optional": true
        },
        {
          "name": "ownerProgram",
          "address": "Lpv4K8Yb6EqKd5dFqF6dwnbNvGSqiceqPLLe3NYDc45"
        },
        {
          "name": "delegationProgram",
          "address": "DELeGGvXpWV2fqJUhqcF5ZSYMS4JTLjteaAMARRSaeSh"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "finishRace",
      "docs": [
        "Runs in the rollup once the race is over: commit the result to Solana",
        "and return the account to this program."
      ],
      "discriminator": [
        174,
        118,
        135,
        231,
        103,
        31,
        171,
        94
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        },
        {
          "name": "magicContext",
          "writable": true,
          "address": "MagicContext1111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "hatch",
      "docs": [
        "Create an incubating creature and ask the VRF oracle for its genome."
      ],
      "discriminator": [
        252,
        228,
        210,
        2,
        100,
        135,
        229,
        207
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "creature",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  99,
                  114,
                  101,
                  97,
                  116,
                  117,
                  114,
                  101
                ]
              },
              {
                "kind": "arg",
                "path": "id"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "oracleQueue",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        },
        {
          "name": "programIdentity",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  100,
                  101,
                  110,
                  116,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "vrfProgram",
          "address": "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"
        },
        {
          "name": "slotHashes",
          "address": "SysvarS1otHashes111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "id",
          "type": "u64"
        },
        {
          "name": "clientSeed",
          "type": "u8"
        }
      ]
    },
    {
      "name": "hatchCallback",
      "docs": [
        "VRF callback: the randomness becomes the genome."
      ],
      "discriminator": [
        102,
        225,
        73,
        135,
        200,
        105,
        38,
        217
      ],
      "accounts": [
        {
          "name": "vrfProgramIdentity",
          "signer": true,
          "address": "4ck1i5Uo9QfhCsrFgfNjUEFpdG2QXfTLJXVKMiV5s97S"
        },
        {
          "name": "creature",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "randomness",
          "type": {
            "array": [
              "u8",
              32
            ]
          }
        }
      ]
    },
    {
      "name": "initialize",
      "discriminator": [
        175,
        175,
        109,
        31,
        13,
        152,
        155,
        237
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "joinRace",
      "docs": [
        "Enter a creature. Its genome is copied into the race, and the entry",
        "fee goes to the base-layer vault."
      ],
      "discriminator": [
        207,
        91,
        222,
        84,
        249,
        246,
        229,
        54
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "creature"
        },
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": []
    },
    {
      "name": "listCreature",
      "docs": [
        "List a creature for sale. A price of zero removes the listing."
      ],
      "discriminator": [
        3,
        154,
        20,
        81,
        98,
        226,
        124,
        127
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "creature"
          ]
        },
        {
          "name": "creature",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "price",
          "type": "u64"
        }
      ]
    },
    {
      "name": "placeBet",
      "docs": [
        "Back a creature before the race starts. Winner-takes-pool."
      ],
      "discriminator": [
        222,
        62,
        67,
        220,
        63,
        166,
        126,
        33
      ],
      "accounts": [
        {
          "name": "bettor",
          "writable": true,
          "signer": true
        },
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ]
          }
        },
        {
          "name": "bet",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  98,
                  101,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "race"
              },
              {
                "kind": "account",
                "path": "bettor"
              }
            ]
          }
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "pick",
          "type": "u8"
        },
        {
          "name": "lamports",
          "type": "u64"
        }
      ]
    },
    {
      "name": "processUndelegation",
      "discriminator": [
        196,
        28,
        41,
        206,
        48,
        37,
        51,
        167
      ],
      "accounts": [
        {
          "name": "baseAccount",
          "writable": true
        },
        {
          "name": "buffer",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  117,
                  110,
                  100,
                  101,
                  108,
                  101,
                  103,
                  97,
                  116,
                  101,
                  45,
                  98,
                  117,
                  102,
                  102,
                  101,
                  114
                ]
              },
              {
                "kind": "account",
                "path": "baseAccount"
              }
            ],
            "program": {
              "kind": "const",
              "value": [
                181,
                183,
                0,
                225,
                242,
                87,
                58,
                192,
                204,
                6,
                34,
                1,
                52,
                74,
                207,
                151,
                184,
                53,
                6,
                235,
                140,
                229,
                25,
                152,
                204,
                98,
                126,
                24,
                147,
                128,
                167,
                62
              ]
            }
          }
        },
        {
          "name": "payer",
          "writable": true
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "accountSeeds",
          "type": {
            "vec": "bytes"
          }
        }
      ]
    },
    {
      "name": "retryBreed",
      "docs": [
        "Re-issue a breed request whose callback never arrived."
      ],
      "discriminator": [
        108,
        174,
        131,
        173,
        57,
        26,
        113,
        255
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "child",
          "writable": true
        },
        {
          "name": "parentA"
        },
        {
          "name": "parentB"
        },
        {
          "name": "oracleQueue",
          "writable": true
        },
        {
          "name": "programIdentity",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  100,
                  101,
                  110,
                  116,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "vrfProgram",
          "address": "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"
        },
        {
          "name": "slotHashes",
          "address": "SysvarS1otHashes111111111111111111111111111"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "clientSeed",
          "type": "u8"
        }
      ]
    },
    {
      "name": "retryHatch",
      "docs": [
        "Re-issue a hatch request whose callback never arrived."
      ],
      "discriminator": [
        149,
        136,
        3,
        87,
        62,
        20,
        112,
        26
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "creature",
          "writable": true
        },
        {
          "name": "oracleQueue",
          "writable": true
        },
        {
          "name": "programIdentity",
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  105,
                  100,
                  101,
                  110,
                  116,
                  105,
                  116,
                  121
                ]
              }
            ]
          }
        },
        {
          "name": "vrfProgram",
          "address": "Vrf1RNUjXmQGjmQrQLvJHs9SNkvDJEsRVFPkfSQUwGz"
        },
        {
          "name": "slotHashes",
          "address": "SysvarS1otHashes111111111111111111111111111"
        },
        {
          "name": "systemProgram",
          "address": "11111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "clientSeed",
          "type": "u8"
        }
      ]
    },
    {
      "name": "settleRace",
      "docs": [
        "Base layer, after the result is committed. Pays the pot and writes each",
        "creature's record. Remaining accounts: (creature, owner) per racer, in",
        "line-up order."
      ],
      "discriminator": [
        172,
        32,
        72,
        212,
        155,
        33,
        161,
        237
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "vault",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  118,
                  97,
                  117,
                  108,
                  116
                ]
              },
              {
                "kind": "account",
                "path": "race"
              }
            ]
          }
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        }
      ],
      "args": []
    },
    {
      "name": "startRace",
      "docs": [
        "Runs in the rollup. Arms the race at the current oracle price and",
        "schedules a crank that calls `tick` on an interval."
      ],
      "discriminator": [
        167,
        209,
        181,
        53,
        90,
        108,
        220,
        120
      ],
      "accounts": [
        {
          "name": "payer",
          "writable": true,
          "signer": true
        },
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "feed"
        },
        {
          "name": "magicProgram",
          "address": "Magic11111111111111111111111111111111111111"
        }
      ],
      "args": [
        {
          "name": "useCrank",
          "type": "bool"
        }
      ]
    },
    {
      "name": "tick",
      "docs": [
        "Runs in the rollup, called by the crank (or by anyone). Permissionless",
        "and deterministic: it reads the oracle price and advances every",
        "creature by one step. Calls that arrive too early, or after the race",
        "has finished, do nothing."
      ],
      "discriminator": [
        92,
        79,
        44,
        8,
        101,
        80,
        63,
        15
      ],
      "accounts": [
        {
          "name": "race",
          "writable": true
        },
        {
          "name": "feed"
        }
      ],
      "args": []
    },
    {
      "name": "transferCreature",
      "discriminator": [
        83,
        163,
        74,
        112,
        95,
        66,
        48,
        39
      ],
      "accounts": [
        {
          "name": "owner",
          "signer": true,
          "relations": [
            "creature"
          ]
        },
        {
          "name": "creature",
          "writable": true
        }
      ],
      "args": [
        {
          "name": "newOwner",
          "type": "pubkey"
        }
      ]
    },
    {
      "name": "withdrawTreasury",
      "discriminator": [
        40,
        63,
        122,
        158,
        144,
        216,
        83,
        96
      ],
      "accounts": [
        {
          "name": "admin",
          "writable": true,
          "signer": true,
          "relations": [
            "treasury"
          ]
        },
        {
          "name": "treasury",
          "writable": true,
          "pda": {
            "seeds": [
              {
                "kind": "const",
                "value": [
                  116,
                  114,
                  101,
                  97,
                  115,
                  117,
                  114,
                  121
                ]
              }
            ]
          }
        }
      ],
      "args": [
        {
          "name": "lamports",
          "type": "u64"
        }
      ]
    }
  ],
  "accounts": [
    {
      "name": "bet",
      "discriminator": [
        147,
        23,
        35,
        59,
        15,
        75,
        155,
        32
      ]
    },
    {
      "name": "creature",
      "discriminator": [
        190,
        165,
        70,
        89,
        66,
        46,
        136,
        221
      ]
    },
    {
      "name": "race",
      "discriminator": [
        114,
        93,
        186,
        119,
        99,
        123,
        162,
        192
      ]
    },
    {
      "name": "treasury",
      "discriminator": [
        238,
        239,
        123,
        238,
        89,
        1,
        168,
        253
      ]
    },
    {
      "name": "vault",
      "discriminator": [
        211,
        8,
        232,
        43,
        2,
        152,
        117,
        119
      ]
    }
  ],
  "errors": [
    {
      "code": 6000,
      "name": "notReady",
      "msg": "Creature is still incubating"
    },
    {
      "code": 6001,
      "name": "notIncubating",
      "msg": "Creature is not waiting for randomness"
    },
    {
      "code": 6002,
      "name": "notOwner",
      "msg": "Only the owner can do this"
    },
    {
      "code": 6003,
      "name": "retryTooSoon",
      "msg": "Randomness request is too recent to retry"
    },
    {
      "code": 6004,
      "name": "sameParent",
      "msg": "Parents must be two different creatures"
    },
    {
      "code": 6005,
      "name": "wrongParent",
      "msg": "Parent does not match the pending child"
    },
    {
      "code": 6006,
      "name": "breedLimit",
      "msg": "This creature has reached its breeding limit"
    },
    {
      "code": 6007,
      "name": "notListed",
      "msg": "Creature is not listed for sale"
    },
    {
      "code": 6008,
      "name": "priceMismatch",
      "msg": "Listing price changed"
    },
    {
      "code": 6009,
      "name": "badRaceParams",
      "msg": "Invalid race parameters"
    },
    {
      "code": 6010,
      "name": "raceNotOpen",
      "msg": "Race is not open"
    },
    {
      "code": 6011,
      "name": "raceNotLive",
      "msg": "Race is not live"
    },
    {
      "code": 6012,
      "name": "raceNotFinished",
      "msg": "Race has not finished"
    },
    {
      "code": 6013,
      "name": "raceNotSettled",
      "msg": "Race is not settled"
    },
    {
      "code": 6014,
      "name": "raceFull",
      "msg": "Race is full"
    },
    {
      "code": 6015,
      "name": "raceEmpty",
      "msg": "Race needs at least one creature"
    },
    {
      "code": 6016,
      "name": "alreadyEntered",
      "msg": "Creature already entered this race"
    },
    {
      "code": 6017,
      "name": "notCreator",
      "msg": "Only the creator can start a race that is not full"
    },
    {
      "code": 6018,
      "name": "wrongFeed",
      "msg": "Wrong price feed account"
    },
    {
      "code": 6019,
      "name": "badFeed",
      "msg": "Price feed account is not a live oracle update"
    },
    {
      "code": 6020,
      "name": "staleFeed",
      "msg": "Price feed is stale"
    },
    {
      "code": 6021,
      "name": "badRemainingAccounts",
      "msg": "Account list does not match the race line-up"
    },
    {
      "code": 6022,
      "name": "badBet",
      "msg": "Invalid bet"
    },
    {
      "code": 6023,
      "name": "betsOutstanding",
      "msg": "Bets are still unclaimed"
    },
    {
      "code": 6024,
      "name": "badRaceAccount",
      "msg": "Not a race account owned by this program"
    },
    {
      "code": 6025,
      "name": "overflow",
      "msg": "Math overflow"
    },
    {
      "code": 6026,
      "name": "badValidator",
      "msg": "Races can only be delegated to an approved rollup validator"
    }
  ],
  "types": [
    {
      "name": "bet",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "race",
            "type": "pubkey"
          },
          {
            "name": "bettor",
            "type": "pubkey"
          },
          {
            "name": "amount",
            "type": "u64"
          },
          {
            "name": "pick",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "creature",
      "docs": [
        "A creature: an owned asset whose genome is the weights of a small neural",
        "net. The net is its trading strategy; the trailing genes drive its looks."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "genome",
            "type": {
              "array": [
                "i8",
                48
              ]
            }
          },
          {
            "name": "generation",
            "type": "u16"
          },
          {
            "name": "parentA",
            "docs": [
              "Parent creature ids, zero for a hatched creature."
            ],
            "type": "u64"
          },
          {
            "name": "parentB",
            "type": "u64"
          },
          {
            "name": "status",
            "type": "u8"
          },
          {
            "name": "kind",
            "type": "u8"
          },
          {
            "name": "breedCount",
            "type": "u8"
          },
          {
            "name": "races",
            "type": "u32"
          },
          {
            "name": "wins",
            "type": "u32"
          },
          {
            "name": "podiums",
            "type": "u32"
          },
          {
            "name": "kos",
            "type": "u32"
          },
          {
            "name": "totalPnlBps",
            "docs": [
              "Sum of race results in basis points of starting equity."
            ],
            "type": "i64"
          },
          {
            "name": "bestPnlBps",
            "type": "i32"
          },
          {
            "name": "earnings",
            "docs": [
              "Lamports won from race pots."
            ],
            "type": "u64"
          },
          {
            "name": "bornAt",
            "type": "i64"
          },
          {
            "name": "requestedAt",
            "type": "i64"
          },
          {
            "name": "price",
            "docs": [
              "Listing price in lamports, zero when not for sale."
            ],
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "race",
      "docs": [
        "Race state. Delegated to the rollup while live, committed back once.",
        "Zero-copy so a tick costs only the net evaluations, and laid out with no",
        "implicit padding (fields ordered by alignment)."
      ],
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "id",
            "type": "u64"
          },
          {
            "name": "entryFee",
            "type": "u64"
          },
          {
            "name": "pot",
            "type": "u64"
          },
          {
            "name": "betTotal",
            "docs": [
              "Total bets while open; net distributable pool once settled."
            ],
            "type": "u64"
          },
          {
            "name": "startTs",
            "type": "i64"
          },
          {
            "name": "endTs",
            "type": "i64"
          },
          {
            "name": "startPrice",
            "type": "i64"
          },
          {
            "name": "lastPrice",
            "type": "i64"
          },
          {
            "name": "lastTickSlot",
            "type": "u64"
          },
          {
            "name": "lastPublishTime",
            "type": "i64"
          },
          {
            "name": "vol",
            "docs": [
              "Market features, shared by every creature (see `sim`)."
            ],
            "type": "i64"
          },
          {
            "name": "volSlow",
            "type": "i64"
          },
          {
            "name": "momFast",
            "type": "i64"
          },
          {
            "name": "momSlow",
            "type": "i64"
          },
          {
            "name": "createdAt",
            "type": "i64"
          },
          {
            "name": "betPools",
            "type": {
              "array": [
                "u64",
                6
              ]
            }
          },
          {
            "name": "creator",
            "type": "pubkey"
          },
          {
            "name": "feed",
            "type": "pubkey"
          },
          {
            "name": "racers",
            "type": {
              "array": [
                {
                  "defined": {
                    "name": "racer"
                  }
                },
                6
              ]
            }
          },
          {
            "name": "priceHist",
            "docs": [
              "Price per tick, relative to the start price in units of 1e-7."
            ],
            "type": {
              "array": [
                "i32",
                240
              ]
            }
          },
          {
            "name": "lazerId",
            "type": "u32"
          },
          {
            "name": "feeNano",
            "docs": [
              "Trading cost per unit of notional turned over, in units of 1e-9."
            ],
            "type": "u32"
          },
          {
            "name": "betsOpen",
            "docs": [
              "Number of unclaimed bets."
            ],
            "type": "u32"
          },
          {
            "name": "pad0",
            "type": "u32"
          },
          {
            "name": "equityHist",
            "docs": [
              "Equity per tick per racer in basis points of starting equity."
            ],
            "type": {
              "array": [
                {
                  "array": [
                    "u16",
                    6
                  ]
                },
                240
              ]
            }
          },
          {
            "name": "tick",
            "type": "u16"
          },
          {
            "name": "totalTicks",
            "type": "u16"
          },
          {
            "name": "tickMs",
            "type": "u16"
          },
          {
            "name": "leverage",
            "type": "u16"
          },
          {
            "name": "posHist",
            "docs": [
              "Position per tick per racer in percent, -100 to 100."
            ],
            "type": {
              "array": [
                {
                  "array": [
                    "i8",
                    6
                  ]
                },
                240
              ]
            }
          },
          {
            "name": "status",
            "type": "u8"
          },
          {
            "name": "racerCount",
            "type": "u8"
          },
          {
            "name": "maxRacers",
            "type": "u8"
          },
          {
            "name": "bump",
            "type": "u8"
          },
          {
            "name": "vaultBump",
            "type": "u8"
          },
          {
            "name": "winner",
            "docs": [
              "Index of the winning racer once finished."
            ],
            "type": "u8"
          },
          {
            "name": "minTickSlots",
            "docs": [
              "Minimum number of rollup slots between two ticks. Chosen by the",
              "creator from the rollup's measured slot time, so the pace of a race",
              "does not depend on an assumed slot duration."
            ],
            "type": "u16"
          }
        ]
      }
    },
    {
      "name": "racer",
      "docs": [
        "One entrant. The genome is copied in at join time so the tick loop needs",
        "no creature accounts inside the rollup."
      ],
      "serialization": "bytemuck",
      "repr": {
        "kind": "c"
      },
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "creature",
            "type": "pubkey"
          },
          {
            "name": "owner",
            "type": "pubkey"
          },
          {
            "name": "equity",
            "docs": [
              "1_000_000 = starting equity."
            ],
            "type": "i64"
          },
          {
            "name": "genome",
            "type": {
              "array": [
                "i8",
                48
              ]
            }
          },
          {
            "name": "position",
            "docs": [
              "Position in per-mille of the race leverage, -1000 (max short) to 1000."
            ],
            "type": "i16"
          },
          {
            "name": "koTick",
            "docs": [
              "Tick at which the creature was liquidated, plus one. Zero while alive."
            ],
            "type": "u16"
          },
          {
            "name": "flips",
            "docs": [
              "Number of long/short reversals."
            ],
            "type": "u16"
          },
          {
            "name": "rank",
            "docs": [
              "Final placing, 1-based. Zero until the race finishes."
            ],
            "type": "u8"
          },
          {
            "name": "pad",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "treasury",
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "admin",
            "type": "pubkey"
          },
          {
            "name": "collected",
            "type": "u64"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    },
    {
      "name": "vault",
      "docs": [
        "Holds entry fees and bets for one race. Stays on the base layer for the",
        "whole race; only the race state is delegated to the rollup."
      ],
      "type": {
        "kind": "struct",
        "fields": [
          {
            "name": "race",
            "type": "pubkey"
          },
          {
            "name": "bump",
            "type": "u8"
          }
        ]
      }
    }
  ]
};

"""Deterministic layers for cloth, wood, metal, dirt and short musical cues."""
from math import exp, sin, tau
from random import Random


def make_foley(rate, mix, pluck, pulse):
    def grain(length, seed, low, high, decay, attack=.001):
        rng = Random(seed)
        slow = fast = 0.0
        a, b = 1 - exp(-tau * low / rate), 1 - exp(-tau * high / rate)
        audio = []
        for i in range(round(length * rate)):
            t = i / rate
            x = rng.uniform(-1, 1)
            slow += a * (x - slow)
            fast += b * (x - fast)
            audio.append((fast - slow) * min(1, t / attack) * exp(-t * decay))
        return audio

    def ring(length, modes, fall=0):
        audio = []
        for i in range(round(length * rate)):
            t = i / rate
            value = sum(amp * exp(-t * damping) * sin(tau * hz * (t - fall * t * t))
                        for hz, amp, damping in modes)
            audio.append(value * min(1, t / .002))
        return audio

    def knock(seed, weight, hits=(1,)):
        layers = []
        for i, gain in enumerate(hits):
            at = i * .031
            layers.extend([(at, pulse(.155, 155 * weight, 57 * weight, 30, .28), gain),
                           (at, grain(.09, seed+i, 330 * weight, 2700 * weight, 38), gain * .78)])
        return mix(.15 + .031 * len(hits), layers)

    def metal(seed, weight=1):
        modes = [(f*weight, amp, damping) for f, amp, damping in
                 [(440,.21,27), (735,.55,16), (1232,.33,20), (1835,.23,24), (2921,.13,38)]]
        return mix(.32, [(0, grain(.11, seed, 1900, 8100, 49), .70), (.002, ring(.31, modes), .93)])

    def sweep(seed, length, edge):
        return mix(length, [(0, grain(length, seed, 410, edge, 11, length*.30), 1),
                            (.025, grain(length, seed+1, 850, edge*1.38, 23, length*.25), .57)])

    def scatter(length, seed, low, high, n):
        rng = Random(seed)
        return mix(length, [(rng.uniform(0, length*.76), grain(.06, seed+i, low, high, rng.uniform(39,115)),
                             rng.uniform(.15,.8)) for i in range(n)])

    def plastic(seed, weight=1):
        return mix(.12, [(0, grain(.055, seed, 1450, 4550, 54), .9),
                         (.003, ring(.11, [(780*weight,.64,63),(1577*weight,.17,74)], 1.8), .5)])

    def crackle(seed, length, edge):
        return mix(length, [(0, scatter(length, seed, 380, edge, 30), .88),
                            (0, grain(length, seed+84, 100, 980, 9, .025), .57)])

    def figure(notes, step, decay, seed):
        return mix((len(notes)-1)*step + decay, [(i*step, pluck(note, decay, seed+i, .24, drive=1.6), gain)
                   for i, chord in enumerate(notes) for note, gain in chord])

    light, medium, heavy = knock(1, 1.23, (1,.22)), knock(8, .94, (1,.33)), knock(16, .71, (1,.44,.16))
    shutter = mix(.23, [(0,plastic(90,1.36),.8), (.026,plastic(92,.78),.6),
                         (.046,grain(.17,93,940,5100,24,.01),.50), (.101,plastic(94,1.25),.22)])
    step = knock(42,.89)
    # Two bars of a small acoustic groove. Dry tails at the seam leave room
    # for the selection sounds, and the stage takes over when combat starts.
    beat = 60 / 101
    menu_layers = []
    for i, root in enumerate((45, 45, 48, 50)):
        start = i * beat * 2
        menu_layers.extend([(start, pluck(root-12, .44, 200+i, .34, drive=1.2), .63),
                            (start+.031, figure([[(root,.51),(root+7,.36),(root+12,.26)]], .1, .57, 210+i), .55),
                            (start+beat*1.48, pluck(root+7, .24, 220+i, .49, drive=1.3), .34),
                            (start, pulse(.18, 130, 56, 21, .25), .38),
                            (start+beat+.013, grain(.13, 230+i, 590, 4410, 45), .32),
                            (start+beat*.52, grain(.09, 240+i, 2600, 6480, 48), .20)])
    return {
        'title-bed': mix(beat*8, menu_layers),
        'impact-light': light,
        'impact-medium': medium,
        'impact-heavy': heavy,
        'impact-counter': mix(.28, [(0,heavy,1), (.009,metal(29,.87),.44)]),
        'guard': mix(.18, [(0,knock(31,1.19),.6), (0,grain(.145,41,1200,4000,34),.69)]),
        'armor': mix(.30, [(0,medium,.49), (.005,metal(32,.63),.72)]),
        'parry': metal(34,1.18),
        'perfect': mix(.45, [(0,metal(35,1.48),.7), (.075,metal(36,1.98),.48)]),
        'clash': mix(.36, [(0,metal(38,.96),.85), (.028,metal(39,.69),.35)]),
        'step': step,
        'land-hard': knock(45,.71,(1,.29)),
        'cloth': sweep(47,.13,3700),
        'rush': mix(.29, [(0,sweep(50,.25,4700),.79), (.135,knock(52,.8),.66)]),
        'grab': mix(.18, [(0,grain(.15,53,590,3350,26,.013),1), (.038,light,.43)]),
        'tech': mix(.21, [(0,plastic(59,.85),.89), (.033,grain(.13,60,260,3420,27),.69)]),
        'burnout': mix(.36, [(0,crackle(63,.29,3700),.79), (0,pulse(.35,120,49,13,.26),.91)]),
        'recover': figure([[(50,.8)],[(57,.48),(62,.32)]],.073,.24,66),
        'dizzy': mix(.41, [(0,metal(67,1.56),.42), (.053,metal(68,1.19),.50), (.138,metal(69,.97),.30)]),
        'ice': mix(.32, [(0,scatter(.26,71,1600,6800,16),.93), (.011,metal(72,1.43),.37)]),
        'ko': mix(.67, [(0,heavy,.77), (.009,pulse(.61,112,49,7,.29),.92), (.054,sweep(75,.44,1690),.67)]),
        'cue-round': figure([[(45,.62)],[(52,.47),(57,.23)]],.119,.29,78),
        'cue-fight': mix(.42, [(0,knock(79,.9),.72),
                               (.016,figure([[(48,.63),(55,.46),(60,.32)]],.1,.40,80),.66)]),
        'cue-victory': figure([[(45,.57),(52,.42)],[(50,.55),(57,.48)],[(53,.57),(60,.43)],[(57,.60),(64,.43),(69,.29)]],.15,.43,83),
        'cue-defeat': figure([[(53,.57),(60,.36)],[(50,.53),(57,.35)],[(45,.61),(52,.40)]],.16,.46,86),
        'cue-draw': figure([[(50,.57),(57,.35)],[(50,.59)]],.16,.39,89),
        'ui-tick': plastic(88,1.25)[:round(rate*.073)],
        'ui-ok': mix(.19, [(0,plastic(89,.97),.71), (.015,pluck(57,.17,89,.7,drive=1.3),.54)]),
        'camera': shutter,
        'flash': mix(.24, [(0,shutter,.73), (.006,scatter(.17,104,2400,8200,9),.67)]),
        'ink': mix(.28, [(0,grain(.24,108,135,970,12,.012),.85),
                         (0,scatter(.23,109,550,3250,15),.60), (.026,pulse(.19,168,85,22,.33),.43)]),
        'spray': mix(.28, [(0,plastic(112,.80),.40), (.014,grain(.265,113,780,6140,7,.027),.86),
                           (.060,scatter(.18,114,1950,6600,9),.39)]),
        'scratch-vinyl': mix(.23, [(0,grain(.13,116,600,2950,16,.023),.61),
                                   (.085,grain(.13,119,890,3900,23,.018),.9)]),
        'bite': mix(.18, [(0,knock(120,1.08),.63), (.015,plastic(121,.72),.73),
                          (.027,grain(.14,122,320,1520,19,.014),.73)]),
        'dog': mix(.37, [(0,ring(.22,[(111,.64,17),(223,.39,19),(408,.20,22)],2.3),.82),
                          (.004,grain(.22,124,330,1250,17,.019),.56),
                          (.168,ring(.21,[(149,.54,21),(284,.32,20),(488,.25,24)],1.8),.66),
                          (.169,grain(.20,125,390,1530,17,.014),.66)]),
        'whip': mix(.23, [(0,sweep(126,.23,5300),.76), (.082,grain(.13,127,950,8100,42),.97),
                          (.081,knock(128,1.4),.3)]),
        'mark': mix(.20, [(0,plastic(130,1.14),.84), (.064,plastic(131,1.17),.56)]),
        'ambulance': mix(.58, [(0,heavy,.93), (.031,metal(132,.46),.65), (.035,crackle(133,.5,3690),.59)]),
        'blade': mix(.25, [(0,sweep(135,.19,6700),.73), (.061,metal(136,1.36),.46)]),
        'blade-draw': mix(.27, [(0,grain(.24,137,1100,5950,15,.021),.72), (.089,metal(138,1.69),.43)]),
        'chant': figure([[(48,.67),(55,.46)],[(50,.53),(57,.31)],[(52,.76),(59,.29)]],.068,.38,139),
        'boot': mix(.23, [(0,knock(142,.7,(1,.14)),.77), (.005,grain(.19,145,510,3380,18,.009),.66)]),
        'shot': mix(.20, [(0,grain(.17,148,240,5680,35),.85), (.002,pulse(.17,235,95,31,.36),1),
                          (.038,plastic(149,.81),.37)]),
        'reload': mix(.36, [(0,plastic(150,.76),.66), (.053,metal(152,.86),.27), (.141,plastic(153,1.24),.55),
                            (.235,knock(154,1.42),.36)]),
        'click': plastic(156,.81),
        'laser': mix(.50, [(0,grain(.33,157,300,7810,8,.036),.69), (.022,pulse(.47,266,64,7,.3),.53),
                            (.031,ring(.45,[(280,.52,9),(597,.34,11),(1177,.32,16)],.84),.51)]),
        'phone': mix(.25, [(0,plastic(158,1.50),.71), (.077,pluck(68,.17,159,.77,drive=1),.61)]),
        'rubber': mix(.20, [(0,plastic(160,.65),.71), (.011,ring(.19,[(710,.62,19),(1260,.22,30)],1.9),.71)]),
        'stamp': mix(.19, [(0,knock(162,.78),.78), (.006,grain(.14,163,790,3260,29,.004),.69)]),
        'paper': mix(.29, [(0,scatter(.26,164,590,3500,13),.73), (.04,sweep(165,.20,4600),.52)]),
        'barrier': mix(.37, [(0,metal(166,.60),.66), (.021,medium,.71), (.060,scatter(.28,167,710,4320,18),.43)]),
        'suitcase': mix(.29, [(0,knock(168,.83,(1,.29)),.85), (.044,plastic(170,.81),.60),
                              (.070,scatter(.18,171,240,2230,12),.54)]),
        'escape': mix(.35, [(0,step,.49), (.094,step,.65), (.159,sweep(173,.18,3970),.58)]),
        'cane': mix(.20, [(0,ring(.19,[(413,.66,41),(915,.31,51),(1429,.19,56)]),.76),
                          (.004,grain(.13,175,330,2800,27),.51)]),
        'shock': mix(.31, [(0,crackle(176,.30,6800),.83), (.023,plastic(177,1.65),.69)]),
        'veto': mix(.33, [(0,knock(179,.63),.77), (.014,metal(180,.66),.57),
                          (.066,scatter(.24,181,550,3800,14),.58)]),
        'fire': mix(.36, [(0,crackle(183,.34,4610),.82), (0,sweep(184,.35,1450),.86),
                          (.038,pulse(.31,130,53,11,.42),.45)]),
        'trident': mix(.34, [(0,metal(185,.74),.83), (.012,sweep(186,.26,3200),.58)]),
        'transform': mix(.75, [(0,crackle(187,.70,3760),.66), (.12,pulse(.61,82,47,6,.5),.93),
                               (.16,figure([[(38,.62),(44,.49)],[(37,.71),(43,.53)]],.20,.37,188),.61)]),
    }

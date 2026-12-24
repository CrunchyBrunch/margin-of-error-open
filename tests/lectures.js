/* Four short lectures, invented for the tests: { file name: [page, page] }. */
'use strict';
module.exports = {
  'Lecture 01 lighthouses.txt': [`Lighthouses
A lighthouse is a tower that carries a strong lamp to guide ships at night.
A Fresnel lens is a lens cut into rings that gathers the light of a lamp into one beam.
Focal plane height is defined as the height of the lamp above the water at high tide.`,
`Range of a light
Geographic range is the distance at which the curve of the sea hides the lamp.
Luminous range is the distance at which the eye can still see the lamp through the air.
Loom: The glow of a lighthouse in the sky before its lamp comes into view.
D = 3.57 * sqrt(h)
E = I / d^2
Example 1
A lamp of 5000 cd shines on a ship that is 50 m away. Find the illuminance at the ship.
E = 5000 / 50^2 = 2 lx`],
  'Lecture 02 bridges.txt': [`Bridges
An abutment is a support at the end of a bridge that carries the load into the ground.
A pier is a support between the two ends of a bridge.
Camber means a small upward bend that is built into a beam before it is loaded.
Dead load is the weight of the bridge itself.
Live load is the weight of the cars, trains and people that cross the bridge.`,
`Stress in a tie rod
s = F / A
e = s / E
k = E * A / L
Example 2
A tie rod with an area of 400 mm^2 carries a force of 30 kN. Find (a) the stress, (b) the stretch of a rod 5 m long with E = 200 GPa.
(a) s = 30000 / 400 = 75 MPa
(b) d = 75 * 5000 / 200000 = 1.875 mm`],
  'Lecture 03 bakery chemistry.txt': [`Bread
Gluten is a net of proteins that forms when flour meets water and is kneaded.
Fermentation is the slow change of sugar into alcohol and gas by yeast.
The Maillard reaction is a reaction between sugars and proteins that browns the crust.
Proofing refers to the last rise of the dough before it goes into the oven.
Remember to bring your apron on Friday!`,
`Baker's percent
H = 100 * W / F
Example 3
A dough holds 650 g of water and 1000 g of flour. Find its hydration.
H = 100 * 650 / 1000 = 65 %`],
  'Lecture 04 sailing.txt': [`Sailing
Apparent wind is the wind that a sailor feels on a moving boat.
True wind is the wind that a person feels on a boat at anchor.
Hull speed is the speed at which the bow wave of a boat grows as long as its waterline.
A keel is a heavy fin under the boat that keeps it upright and stops it from sliding sideways.`,
`v = 1.34 * sqrt(L)
R = m * g * GZ
Example 4
A boat of 2000 kg heels until its righting arm is 0.4 m. Find the righting moment.
R = 2000 * 9.81 * 0.4 = 7848 N m`],
};

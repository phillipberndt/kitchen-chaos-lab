export default {
  name: 'remote-car-doorbell',
  idea: 'tap the remote control lying behind the toy car: its click winds the car like a tap (an RC car), and the car drives off into the doorbell, which rings and switches on the fan',
  setup: () => {
    const g = window.kcl.game;
    S.remote = g.add('remote', -2.1, -0.2);
    S.car = g.add('toycar', -1.0, -0.2);
    S.bell = g.add('doorbell', 1.6, -0.15);
    S.fan = g.add('fan', 2.7, -0.4, { on: false });
  },
  async play(p) {
    await p.wait(500);
    await p.tap(await p.at(() => S.remote.parts[0].body.translation()));
    await p.wait(3000);
  },
  // The click went to the car (on its own, the remote would have switched the fan on directly).
  goal: () => S.fan.state.on && S.car.rt.clickedAt !== undefined,
};

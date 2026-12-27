const assert = require("node:assert/strict");
module.exports = async (a, b, app) => {
  const run = (w, expr) =>
    w.webContents.executeJavaScript(
      "(()=>{const c=window.check;" + expr + "})()",
    );
  const wait = async (w, expr, attempts = 80) => {
    for (let i = 0; i < attempts; i++) {
      if (await run(w, "return " + expr)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw Error(expr);
  };
  try {
    await wait(a, "c?.online.value&&c.other.value.name");
    await wait(b, "c?.online.value");
    await wait(a, "c.d.notes.some(n=>n.id==='legacy')&&!!c.d.pet.id");
    await wait(
      a,
      "document.querySelectorAll('svg').length===1&&!document.body.innerText.trim()",
    );
    if (process.argv.includes("--public-test"))
      console.log("Testing", await run(a, "return c.d.url"));
    const sleepMs = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    async function checkNest(w) {
      await wait(w, "!c.mini.value&&c.tab.value==='主页'");
      await sleepMs(480);
      assert(w.isVisible() && !w.isMinimized(), "nest window is hidden");
      assert(
        await run(
          w,
          "return !c.mini.value && document.querySelector('main:not(.exiting)')!==null && document.body.innerText.includes('我们的猫窝')",
        ),
        "nest closed while opening",
      );
      const frame = await w.webContents.capturePage();
      const { width, height } = frame.getSize();
      const pixels = frame.toBitmap();
      let opaque = 0;
      for (let i = 3; i < pixels.length; i += 4) if (pixels[i] > 245) opaque++;
      console.log(
        "nest",
        width,
        height,
        "opaque",
        opaque / (pixels.length / 4),
      );
      assert(
        width >= 350 && height >= 450 && opaque > (pixels.length / 4) * 0.94,
      );
    }
    if (process.argv.includes("--nest")) {
      const press = (i) => a.testMenu.getMenuItemById("key" + i).click();
      a.showInactive();
      b.showInactive();
      press(7);
      await checkNest(a);
      press(9);
      await sleepMs(95);
      press(7);
      await checkNest(a);
      a.hide();
      press(7);
      await checkNest(a);
      for (let i = 0; i < 4; i++) {
        press(9);
        await wait(a, "c.mini.value");
        press(7);
        await checkNest(a);
      }
      console.log("PASS nest recovery");
      if (process.argv.includes("--inspect-nest")) await sleepMs(45000);
      return app.exit(0);
    }
    if (process.argv.includes("--idle-pair")) {
      const bothReady = async () => {
        for (const w of [a,b]) await wait(w,
          "c.linked.value&&c.paired.value&&c.playable.value&&c.visitReady.value&&c.other.value.available&&c.state.value==='浏览'&&c.other.value.state==='浏览'",150);
      };
      for (const w of [a,b]) {
        w.showInactive();
        await run(w, "c.mode.value='编程';c.d.share=false;c.d.allow=false;c.linked.value=false;c.toggleBooth()");
      }
      await bothReady();
      console.log("PASS fixed idle from two busy profiles");
      const lead = await run(a,"return c.d.pet.id<c.d.partner.id") ? a : b;
      const peer = lead === a ? b : a;
      await wait(peer,"c.guest.value && !!c.story.value",145);
      console.log("PASS autonomous visit",await run(peer,"return c.story.value"));
      await run(lead,"return c.playFromMenu('reset')");
      await bothReady();
      await run(peer,"c.show('配对')");
      await wait(lead,"c.other.value.showBlock==='panel'&&!c.paired.value");
      await run(lead,"return c.playFromMenu('auto')");
      await wait(lead,"document.body.innerText.includes('对方请收起窗口')");
      await run(peer,"c.size(true)");
      await bothReady();
      await run(peer,"return c.playFromMenu('auto')");
      for (const w of [a,b]) await wait(w,"['highfive','yarn','stars'].includes(c.motion.value)");
      console.log("PASS immediate retry after panel, both peers play");
      await run(lead,"c.d.quiet=true");
      await wait(peer,"!c.paired.value");
      await run(lead,"c.d.quiet=false");
      await bothReady();
      await run(peer,"c.disconnect()");
      await wait(lead,"!c.online.value");
      await bothReady();
      console.log("PASS quiet, reconnect and re-arm");
      return app.exit(0);
    }
    if (process.argv.includes("--live-ai")) {
      const press = (w, i) => w.testMenu.getMenuItemById("key" + i).click();
      for (const w of [a, b]) {
        w.showInactive();
        await wait(w, "c.remoteAI.value");
        assert(!(await run(w, "return c.cloud.value")));
        await run(w, "c.mode.value='浏览';c.d.visits=true;c.d.cloud=true");
      }
      const ready = async () => {
        for (const w of [a, b])
          await wait(
            w,
            "c.paired.value&&c.visitReady.value&&c.other.value.available&&c.playable.value",
            150,
          );
      };
      await ready();
      await wait(
        a,
        "c.lastResult.value.startsWith('DeepSeek')||c.motion.value",
        180,
      );
      console.log(
        "Auto",
        await run(a, "return c.lastResult.value"),
        await run(b, "return c.lastResult.value"),
      );
      assert(
        (
          (await run(a, "return c.lastResult.value")) ||
          (await run(b, "return c.lastResult.value"))
        ).startsWith("DeepSeek"),
      );
      press(a, 8);
      await wait(b, "c.paused.value");
      await ready();
      for (const w of [a, b]) {
        await run(w, "c.lastResult.value=''");
        press(w, 10);
        await wait(w, "!!c.lastResult.value", 120);
        const result = await run(w, "return c.lastResult.value");
        console.log("F10", result);
        assert(result.startsWith("DeepSeek"));
        await ready();
      }
      press(a, 5);
      await wait(b, "c.replyKind.value==='hug'");
      press(a, 9);
      await ready();
      press(b, 6);
      await wait(a, "c.todayBook.value.received===1");
      await wait(b, "c.todayBook.value.sent===1");
      press(b, 9);
      await ready();
      press(a, 11);
      await wait(a, "!!document.querySelector('.daybook')");
      await sleepMs(800);
      console.log(await run(a, "return c.todayBook.value"));
      assert(
        await run(
          a,
          "return c.todayBook.value.sent===1&&c.todayBook.value.cats>=1",
        ),
      );
      require("fs").writeFileSync(
        "release/today-agent.png",
        (await a.webContents.capturePage()).toPNG(),
      );
      return app.exit(0);
    }
    if (process.argv.includes("--keys")) {
      const press = (i) => {
        console.log("key", a.testMenu.getMenuItemById("key" + i).label);
        assert(
          ["", "Control+Alt+"].some((p) =>
            require("electron").globalShortcut.isRegistered(p + "F" + i),
          ),
        );
        a.testMenu.getMenuItemById("key" + i).click();
      };
      for (const w of [a, b]) {
        w.showInactive();
        await run(w, "c.mode.value='浏览';c.d.visits=true");
      }
      const ready = async () => {
        for (const w of [a, b])
          await wait(
            w,
            "c.paired.value&&c.visitReady.value&&c.other.value.available&&c.playable.value",
          );
      };
      await ready();
      press(8);
      await wait(b, "c.paused.value");
      for (const [i, scene, prop] of [
        [1, "cuddle", "heart"],
        [2, "yarn", "rollRight"],
        [3, "glow", "flyRight"],
        [4, "nap", "dream"],
      ]) {
        press(i);
        await wait(b, "c.guest.value&&c.story.value==='" + scene + "'");
        assert(await run(a, "return !document.querySelector('.homeLane')"));
        await wait(b, "c.beat.value[3]==='" + prop + "'");
        console.log("PASS", i, scene, prop);
        press(9);
        await ready();
      }
      press(5);
      await wait(b, "c.replyKind.value==='hug'");
      console.log("PASS hug");
      press(9);
      await ready();
      press(6);
      await wait(
        b,
        "c.d.items.some(x=>x.file?.name==='RemoteLove.png'&&x.file.data.startsWith('iVBOR'))",
      );
      await wait(a, "c.d.items.some(x=>x.file&&x.ok)");
      await wait(b, "c.guest.value");
      console.log("PASS photo and ACK");
      press(9);
      await ready();
      press(7);
      await checkNest(a);
      press(9);
      await ready();
      press(8);
      await wait(b, "!c.paused.value");
      console.log("PASS nest, reset, resume");
      await run(b, "c.disconnect()");
      await wait(a, "!c.online.value");
      await ready();
      console.log("PASS reconnect");
      return app.exit(0);
    }
    if (process.argv.includes("--booth")) {
      const pick = (w, id) => {
        const item = w.testMenu.getMenuItemById(id);
        assert(item?.enabled, id);
        item.click();
      };
      const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
      for (const w of [a, b]) {
        w.showInactive();
        await run(w, "c.mode.value='浏览';c.d.visits=true");
      }
      for (const w of [a, b])
        await wait(w, "c.paired.value && c.other.value.available");
      const lead = (await run(a, "return c.d.pet.id<c.d.partner.id")) ? a : b;
      const peer = lead === a ? b : a;
      pick(lead, "gap15");
      pick(lead, "first5");
      for (const w of [a, b])
        await wait(w, "c.timing.value.first===5&&c.timing.value.gap===15");
      await run(peer, "c.d.quiet=true");
      await wait(lead, "!c.paired.value&&!c.demoDeadline()");
      await sleep(5400);
      assert.equal(
        await run(lead, "return c.away.value||!!c.motion.value"),
        false,
      );
      const t = Date.now();
      await run(peer, "c.d.quiet=false");
      await wait(peer, "c.guest.value");
      assert(Date.now() - t >= 4900);
      console.log("PASS show quiet and autonomous visit", Date.now() - t);
      await wait(peer, "c.story.value==='yarn'");
      await wait(peer, "c.beat.value[1]==='meet'");
      await wait(lead, "c.echo.value==='ball'");
      // Let the automatic visitor return naturally. Only time spent available counts.
      await wait(
        lead,
        "c.paired.value && c.playable.value && c.demoDeadline()>0",
        205,
      );
      const secondAt = Date.now();
      await wait(
        lead,
        "['stars','yarn','highfive'].includes(c.motion.value)",
        190,
      );
      assert(Date.now() - secondAt >= 14600);
      await wait(peer, "['stars','yarn','highfive'].includes(c.motion.value)");
      console.log("PASS repeated shared interaction", Date.now() - secondAt);
      pick(lead, "reset");
      await wait(lead, "c.paired.value && c.playable.value && !c.motion.value");
      pick(peer, "first30");
      await wait(lead, "c.timing.value.first===30");
      const count = () =>
        run(peer, "return c.d.items.filter(i=>i.op==='gesture').length");
      for (let round = 1; round <= 3; round++) {
        pick(lead, "visit");
        await wait(peer, "c.guest.value");
        await wait(peer, "!!c.story.value && c.beat.value[1]==='look'");
        await sleep(90);
        pick(peer, "reset");
        await wait(lead, "c.paired.value&&c.playable.value");
        await wait(
          peer,
          "!c.story.value && !document.querySelector('.duetProp')",
        );
        pick(lead, "ball");
        await wait(peer, "c.ballHere.value");
        pick(lead, "reset");
        await wait(peer, "!c.motion.value&&!c.ballHere.value");
        pick(lead, "hug");
        pick(lead, "hug");
        await wait(peer, "c.replyKind.value==='hug'");
        assert.equal(await count(), round);
        pick(peer, "reset");
        await wait(lead, "c.paired.value&&c.playable.value&&!c.motion.value");
        assert.equal(await count(), round);
        console.log("PASS booth controls and reset", round);
      }
      pick(peer, "first0");
      await wait(lead, "!c.timing.value.first && !c.demoDeadline()");
      await run(peer, "c.disconnect()");
      await wait(lead, "!c.online.value");
      pick(lead, "visit");
      await sleep(400);
      assert.equal(await run(lead, "return c.away.value"), false);
      console.log("PASS ordinary timing, disconnected guard");
      app.exit(0);
      return;
    }
    if (process.argv.includes("--duet")) {
      const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
      for (const w of [a, b]) {
        w.showInactive();
        await run(w, "c.mode.value='浏览';c.d.visits=true");
      }
      for (const w of [a, b])
        await wait(w, "c.paired.value&&c.other.value.available");
      const lead = (await run(a, "return c.d.pet.id<c.d.partner.id")) ? a : b;
      const peer = lead === a ? b : a;
      const sample = async (label) => {
        await sleep(285);
        require("fs").writeFileSync(
          require("path").join(
            require("os").tmpdir(),
            "duet-" + label + ".png",
          ),
          (await peer.webContents.capturePage()).toPNG(),
        );
      };
      for (const [idx, name] of ["yarn", "glow", "nap"].entries()) {
        await wait(lead, "c.playable.value&&c.other.value.available");
        await run(lead, "c.forceTimers()");
        await wait(peer, "c.story.value==='" + name + "'");
        await wait(peer, "c.beat.value[1]==='meet'");
        await sample(name + "-meet");
        await wait(peer, "c.beat.value[0]>=5400");
        await sample(name);
        await wait(
          lead,
          "c.echo.value==='" +
            { yarn: "ball", glow: "light", nap: "nap" }[name] +
            "'",
        );
        require("fs").writeFileSync(
          require("path").join(
            require("os").tmpdir(),
            "duet-" + name + "-door.png",
          ),
          (await lead.webContents.capturePage()).toPNG(),
        );
        if (!idx) {
          const { x, y } = await run(
            peer,
            "const r=document.querySelector('.duetProp:not(.glimmer-leave-active)').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}",
          );
          for (const type of ["mouseDown", "mouseUp"])
            peer.webContents.sendInputEvent({
              type,
              x,
              y,
              button: "left",
              clickCount: 1,
            });
          await wait(peer, "c.bounce.value", 6);
        }
        await wait(peer, "c.beat.value[3]==='heart'");
        await sample(name + "-close");
        await wait(
          lead,
          "c.d.items.filter(i=>i.kind==='visit').length===" + (idx + 1),
        );
        await wait(peer, "!c.guest.value&&!c.story.value");
        await wait(
          peer,
          "c.playable.value&&!document.querySelector('.duetProp')",
        );
        console.log("PASS duet", name);
      }
      await wait(lead, "c.playable.value&&c.other.value.available");
      await run(lead, "c.forceTimers()");
      await wait(peer, "c.beat.value[1]==='meet'");
      await run(peer, "c.mode.value='编程'");
      await wait(
        peer,
        "!c.guest.value&&!c.story.value&&!document.querySelector('.duetProp')",
      );
      await wait(lead, "!c.away.value");
      assert(
        await run(peer, "return c.d.items.length===3&&!c.replyKind.value"),
      );
      console.log(
        "PASS work interrupt; three shared memories; zero proxy messages",
      );
      app.exit(0);
      return;
    }
    if (process.argv.includes("--handoff")) {
      for (const w of [a, b]) {
        w.showInactive();
        await run(w, "c.d.visits=true;c.mode.value='浏览'");
      }
      await wait(a, "c.other.value.available&&c.paired.value");
      const owners = async (w) =>
        run(
          w,
          "return Array.from(document.querySelectorAll('.lane>svg'),s=>s.dataset.owner)",
        );
      const inspect = async (label) => {
        for (const [i, w] of [a, b].entries()) {
          require("fs").writeFileSync(
            require("path").join(
              require("os").tmpdir(),
              "cross-" + label + "-" + i + ".png",
            ),
            (await w.webContents.capturePage()).toPNG(),
          );
        }
        console.log(label, (await owners(a)).length, (await owners(b)).length);
      };
      for (const w of [a, b])
        await run(
          w,
          `
        window.framesSeen=[];
        function scan(){
          const nodes=document.querySelectorAll('.lane>svg');
          window.framesSeen.push([Date.now(),...Array.from(nodes,s=>s.dataset.owner)]);
          requestAnimationFrame(scan)
        }scan();`,
        );
      await run(a, "c.visit()");
      await new Promise((r) => setTimeout(r, 520));
      await inspect("out");
      await wait(b, "c.beat.value[1]==='meet'");
      await new Promise((r) => setTimeout(r, 260));
      await inspect("together");
      assert.equal((await owners(a)).length, 0);
      assert.equal(new Set(await owners(b)).size, 2);
      await run(a, "c.returnNow()");
      await new Promise((r) => setTimeout(r, 520));
      await inspect("back");
      await wait(a, "c.playable.value && c.paired.value");
      await inspect("done");
      const id = await run(a, "return c.d.pet.id");
      const seen = await run(
        b,
        "return window.framesSeen.filter(f=>f.includes(c.d.partner.id)).map(f=>f[0])",
      );
      assert(seen.length > 20);
      const dup = await run(
        a,
        "return window.framesSeen.filter(f=> f.includes(c.d.pet.id)&&f[0]>=" +
          seen[0] +
          "&&f[0]<=" +
          seen.at(-1) +
          ").length",
      );
      assert.equal(dup, 0);
      assert.deepEqual(await owners(a), [id]);
      await run(a, "c.sendGesture('hug')");
      await wait(b, "c.replyKind.value==='hug'");
      assert(
        await run(
          b,
          "return document.querySelectorAll('.pet svg.resident').length===1&&!document.querySelector('.gate svg,.guest')",
        ),
      );
      console.log("PASS ownership on all sampled frames", seen.length);
      app.exit(0);
      return;
    }
    if (process.argv.includes("--flight")) {
      for (const w of [a, b]) {
        w.showInactive();
        await run(w, "c.mode.value='浏览'");
      }
      await new Promise((r) => setTimeout(r, 500));
      const area = require("electron").screen.getPrimaryDisplay().workArea;
      a.setPosition(area.x, area.y + 80);
      b.setPosition(area.x + area.width - 132, area.y + 80);
      const anchor = async (w) =>
        w.getBounds().x +
        (await run(
          w,
          "return document.querySelector('.homeLane').getBoundingClientRect().left",
        ));
      const base = await anchor(b);
      for (let i = 0; i < 2; i++) {
        for (const w of [a, b])
          await run(
            w,
            `
          window.samples=[];
          const start=performance.now();
          function sample(t){
            const svg=document.querySelector('.lane.cross-leave-active > svg,.lane.cross-enter-active > svg');
            if(svg){
              const x=new DOMMatrix(getComputedStyle(svg).transform).m41;
              window.samples.push([Math.round(t-start),Math.round(x*10)/10])
            }
            if(t-start<2850) requestAnimationFrame(sample);
          }
          requestAnimationFrame(sample)`,
          );
        await run(a, "c.visit()");
        await new Promise((r) => setTimeout(r, 2920));
        if (!i) {
          assert.equal(
            await run(a, "return !!document.querySelector('.rightSide')"),
            true,
          );
          assert.equal(
            await run(b, "return !!document.querySelector('.rightSide')"),
            false,
          );
          assert.equal(await anchor(b), base);
        }
        for (const w of [a, b]) {
          const data = await run(w, "return window.samples");
          const deltas = data
            .slice(1)
            .map(([t, x], k) => [t - data[k][0], Math.abs(x - data[k][1]), x])
            .filter(([dt, dx, x]) => x < -12 && x > -143 && dt > 0);
          assert(deltas.length > 5);
          const pauses = deltas
            .filter(([dt, dx]) => dx / dt < 0.075)
            .reduce((n, [dt]) => n + dt, 0);
          assert(pauses < 65, "Mid-flight slowdown " + pauses);
          console.log(
            i,
            w === a ? "home" : "guest",
            "frames",
            data.length,
            "max gap",
            Math.max(...deltas.map((d) => d[0])),
            "slow travel ms",
            pauses,
            "peak px/ms",
            Math.max(...deltas.map((d) => d[1] / d[0])).toFixed(2),
          );
        }
      }
      app.exit(0);
      return;
    }
    // Two disposable real desktop targets for manual mouse and DPI checks.
    if (process.argv.includes("--hands")) {
      for (const [i, w] of [a, b].entries()) {
        w.setPosition(460 + i * 430, 340);
        w.showInactive();
        await run(w, "c.mode.value='浏览'");
      }
      setTimeout(() => app.exit(0), 120000);
      return;
    }
    if (process.argv.includes("--companionship")) {
      for (const w of [a, b]) {
        w.showInactive();
        await run(w, "c.mode.value='浏览';c.d.visits=true");
      }
      await wait(a, "c.paired.value");
      await run(a, "c.queue({body:'稍后看',when:'放在桌上'})");
      await wait(
        b,
        "document.querySelector('.bubble.unread')&&c.visitReady.value&&c.playable.value",
      );
      const press = { x: 62, y: 65, button: "left", clickCount: 1 };
      a.webContents.sendInputEvent({ type: "mouseDown", ...press });
      await wait(
        a,
        "document.querySelector('.fastbar button:last-child:not(:disabled)')",
      );
      a.webContents.sendInputEvent({ type: "mouseUp", ...press });
      await run(
        a,
        "document.querySelector('.fastbar button:last-child').click()",
      );
      await wait(b, "c.ballHere.value&&document.querySelector('.gate.yarn')");
      await run(b, "document.querySelector('.gate.yarn').click()");
      await wait(a, "c.ballHere.value");
      await wait(a, "c.d.items.some(i=>i.op==='house'&&i.kind==='yarn')");
      await new Promise((r) => setTimeout(r, 2050));
      const anchor = a.getBounds();
      const pos = await run(
        a,
        "const r=document.querySelector('.resident .wool').getBoundingClientRect();return {x:Math.round(r.x+r.width/2),y:Math.round(r.y+r.height/2)}",
      );
      const mouse = (type, x, y) =>
        a.webContents.sendInputEvent({
          type,
          x,
          y,
          button: "left",
          clickCount: 1,
          modifiers: ["leftButtonDown"],
        });
      mouse("mouseDown", pos.x, pos.y);
      mouse("mouseMove", pos.x - 28, pos.y - 11);
      await wait(a, "document.querySelector('.wool')?.style.translate");
      mouse("mouseUp", pos.x - 28, pos.y - 11);
      await wait(b, "c.ballHere.value");
      assert.deepEqual(
        a.getBounds().x + a.getBounds().width,
        anchor.x + anchor.width,
      );
      await wait(b, "c.d.items.filter(i=>i.kind==='yarn').length===1");
      await run(b, "c.d.quiet=true;c.disconnect()");
      await wait(a, "!c.online.value");
      await run(
        a,
        "c.sendGesture('wave');c.sendGesture('pat');c.sendGesture('hug')",
      );
      await run(b, "c.connect()");
      await wait(
        b,
        "c.d.items.filter(i=>i.op==='gesture'&&!i.shown).length===3&&!c.replyKind.value",
      );
      await wait(a, "c.d.items.filter(i=>i.op==='gesture'&&i.ok).length===3");
      await b.reload();
      await wait(
        b,
        "c?.online.value&&c.d.quiet&&c.d.items.filter(i=>i.op==='gesture').length===3",
      );
      await run(b, "c.mode.value='专注';c.d.quiet=false");
      await new Promise((r) => setTimeout(r, 600));
      assert.equal(await run(b, "return c.replyKind.value"), "");
      await run(b, "c.mode.value='浏览'");
      await wait(
        b,
        "c.replyKind.value==='hug'&&document.querySelector('.reply-token')&&c.d.items.filter(i=>i.op==='gesture').every(i=>i.shown)",
      );
      await run(b, "document.querySelector('.reply-token').click()");
      await wait(a, "c.replyKind.value==='hug'");
      await wait(
        b,
        "c.d.items.filter(i=>i.op==='gesture'&&i.mine&&i.ok).length===1",
      );
      await b.reload();
      await wait(
        b,
        "c?.online.value&&c.d.items.filter(i=>i.op==='gesture').length===4",
      );
      await run(b, "c.mode.value='浏览'");
      await wait(
        b,
        "c.playable.value&&!c.ballHere.value&&document.querySelector('.bubble.unread')",
      );
      assert.equal(
        await run(
          b,
          "return c.d.items.filter(i=>i.kind==='match'||(i.op==='gesture'&&!i.mine&&!i.shown)).length",
        ),
        0,
      );
      console.log(
        "PASS unread coexistence, ball return, queued gestures, quiet, restart, one-tap reply",
      );
      app.exit(0);
      return;
    }
    if (process.argv.includes("--drop")) {
      for (const w of [a, b]) {
        w.showInactive();
        await run(w, "c.mode.value='浏览'");
      }
      const drop = (code, target = ".resident") =>
        run(
          a,
          `const d=new DataTransfer();${code};document.querySelector('${target}').dispatchEvent(new DragEvent('drop',{dataTransfer:d,bubbles:true,cancelable:true}))`,
        );
      await run(
        a,
        "c.text.value='保留草稿';c.quick.value='聊天草稿';c.when.value='等 TA 休息';c.file.value={name:'private.txt'}",
      );
      await drop(
        "d.items.add(new File([Uint8Array.from([0,1,2,3])],'test.png',{type:'image/png'}));d.items.add(new File(['abc'],'second.txt'))",
      );
      await wait(b, "c.shown.value.length===2");
      await wait(
        a,
        "c.d.items.every(i=>i.ok)&&document.querySelector('.travelling')",
      );
      assert(
        await run(
          b,
          "return c.shown.value.some(i=>i.file.name==='test.png'&&i.file.data==='AAECAw=='&&i.file.mime==='image/png')&&c.shown.value.every(i=>!i.body&&i.when==='立即送')",
        ),
      );
      await drop(
        "d.setData('text/uri-list','# test\\r\\nhttps://example.org/abc?q=1')",
      );
      await wait(
        b,
        "c.shown.value.length===3&&c.shown.value[0].body==='https://example.org/abc?q=1'&&!c.shown.value[0].file",
      );
      assert(
        await run(
          a,
          "return c.text.value==='保留草稿'&&c.quick.value==='聊天草稿'&&c.when.value==='等 TA 休息'&&c.file.value.name==='private.txt'&&!document.querySelector('.quick,.sheet,header')",
        ),
      );
      await drop("d.setData('text/plain','不应自动发出去')");
      await drop("d.items.add(new File([new Uint8Array(4194305)],'big.bin'))");
      await drop("d.setData('text/plain','https://example.org/draft')", "main");
      await wait(
        a,
        "document.querySelector('.sheet')&&c.text.value==='https://example.org/draft'",
      );
      assert.equal(await run(a, "return c.d.items.length"), 3);
      await run(a, "c.size(true)");
      b.close();
      await run(b, "c.disconnect()");
      await wait(a, "!c.online.value");
      await drop("d.setData('text/plain','https://example.org/offline')");
      await wait(a, "c.d.items.length===4");
      await run(b, "c.connect()");
      await wait(
        b,
        "c.shown.value.length===4&&c.shown.value[0].body==='https://example.org/offline'",
      );
      console.log(
        "PASS cat drop instant files, URL, drafts, invalid, offline, reconnect",
      );
      app.exit(0);
      return;
    }
    if (process.argv.includes("--delivery")) {
      a.showInactive();
      b.showInactive();
      await run(b, "c.mode.value='游戏'");
      await wait(a, "c.other.value.state==='游戏'");
      await run(
        a,
        "for(const when of ['游戏结束','等 TA 休息','下次启动','定时送','放在桌上'])c.queue({body:when,when,time:new Date(Date.now()+3600000).toISOString()})",
      );
      await wait(a, "c.d.items.length===5&&c.d.items.every(i=>i.ok)");
      assert.deepEqual(await run(b, "return c.shown.value.map(i=>i.body)"), [
        "放在桌上",
      ]);
      await run(b, "c.d.quiet=true;c.mode.value='办公';c.tick()");
      assert.equal(await run(b, "return c.shown.value.length"), 1);
      await run(b, "c.d.quiet=false;c.tick()");
      await wait(
        b,
        "c.shown.value.length===2&&c.shown.value.some(i=>i.body==='游戏结束')",
      );
      await run(b, "c.mode.value='浏览';c.tick()");
      await wait(
        b,
        "c.shown.value.length===3&&c.shown.value.some(i=>i.body==='等 TA 休息')",
      );
      await run(
        b,
        "c.d.items.find(i=>i.when==='定时送').time=new Date(Date.now()-5000).toISOString();c.tick()",
      );
      await wait(b, "c.shown.value.length===4");
      await b.reload();
      await wait(b, "c?.online.value&&c.shown.value.length===5");
      assert.equal(
        await run(b, "return new Set(c.shown.value.map(i=>i.id)).size"),
        5,
      );
      console.log(
        "PASS delivery game, break, restart, timed, silent and no duplicate",
      );
      app.exit(0);
      return;
    }
    if (process.argv.includes("--sensor")) {
      await wait(a, "c.sensorReady.value");
      await wait(b, "c.sensorReady.value&&c.other.value.state===c.state.value");
      console.log(
        "PASS real foreground sampler and sync",
        await run(a, "return c.state.value"),
      );
      app.quit();
      return;
    }
    if (process.argv.includes("--natural")) {
      for (const w of [a, b]) {
        w.showInactive();
        await run(w, "c.mode.value='浏览';c.enableScheduler()");
      }
      await wait(a, "c.paired.value");
      const start = Date.now();
      for (const w of [a, b])
        await wait(
          w,
          "['yarn','stars','highfive'].includes(c.motion.value)",
          520,
        );
      const action = await run(a, "return c.motion.value");
      assert.equal(await run(b, "return c.motion.value"), action);
      assert(Date.now() - start > 43000);
      await wait(a, "!c.motion.value");
      await wait(b, "!c.motion.value");
      for (const w of [a, b])
        assert(
          await run(
            w,
            "return !c.d.items.length && !document.body.innerText.trim()",
          ),
        );
      console.log(
        "PASS autonomous paired action and fade",
        action,
        Date.now() - start,
      );
      app.exit(0);
      return;
    }
    if (process.argv.includes("--activity")) {
      for (const w of [a, b]) {
        w.showInactive();
        await run(w, "c.mode.value='编程';c.d.visits=true");
      }
      await wait(a, "c.other.value.state==='编程'");
      for (const s of ["专注", "游戏", "办公", "离开", "学习", "编程"]) {
        await run(a, "c.mode.value='" + s + "'");
        await wait(b, "c.other.value.state==='" + s + "'");
        assert.equal(
          await run(
            a,
            "return c.playable.value||c.visitReady.value||c.canRoam.value",
          ),
          false,
        );
      }
      await run(a, "c.mode.value='浏览'");
      await wait(a, "c.playable.value&&c.deadline()-Date.now()<=12000");
      const start = Date.now();
      await run(a, "c.enableScheduler()");
      await wait(a, "c.motion.value==='stretch'", 165);
      assert(Date.now() - start > 11000);
      await run(a, "c.d.quiet=true");
      await wait(a, "!c.motion.value&&!c.playable.value");
      await run(a, "c.d.quiet=false;c.mode.value='编程'");
      await wait(b, "c.other.value.state==='编程'");
      await run(a, "c.mode.value='浏览'");
      await wait(a, "c.deadline()-Date.now()>30000");
      await run(a, "c.rest()");
      await wait(b, "c.other.value.state==='离开'&&!c.other.value.available");
      await run(a, "c.rest()");
      await wait(b, "c.other.value.state==='浏览'");
      await run(a, "c.d.quiet=false;c.d.lively=false");
      await run(b, "c.mode.value='浏览'");
      await wait(b, "c.other.value.state==='浏览'&&!c.other.value.available");
      await run(a, "c.d.lively=true;c.openChat()");
      await wait(a, "!c.visitReady.value");
      for (const w of [a, b]) await run(w, "c.forceTimers()");
      assert.equal(await run(a, "return c.away.value||c.guest.value"), false);
      await run(a, "c.size(true)");
      await wait(b, "c.paired.value&&c.other.value.available");
      await run(a, "return window.desk('hide')");
      await wait(b, "!c.other.value.available&&!c.paired.value");
      await run(a, "return window.desk('restore')");
      await wait(b, "c.paired.value&&c.other.value.available");
      const first = (await run(a, "return c.d.pet.id<c.d.partner.id")) ? a : b;
      const second = first === a ? b : a;
      for (const key of ["allow", "share"]) {
        await run(second, "c.d." + key + "=false");
        await wait(first, "!c.other.value.available");
        await run(first, "c.forceTimers()");
        assert.equal(await run(first, "return c.away.value"), false);
        await run(second, "c.d." + key + "=true");
        await wait(first, "c.other.value.available");
      }
      await run(first, "c.forceTimers()");
      await wait(second, "c.guest.value");
      await run(second, "c.d.quiet=true");
      await wait(first, "!c.away.value");
      await wait(second, "!c.guest.value");
      console.log(
        "PASS work, game, rest, timing, quiet, disabled, chat, tray, auto visit, recall",
      );
      app.exit(0);
      return;
    }
    if (process.argv.includes("--typing")) {
      a.showInactive();
      await run(a, "c.mode.value='编程'");
      await wait(a, "!!document.querySelector('.resident.work .keyboard')");
      await wait(b, "c.other.value.state==='编程'");
      await new Promise((r) => setTimeout(r, 400));
      const positions = new Set();
      for (let i = 0; i < 8; i++) {
        const diff = await run(
          a,
          "const paws=document.querySelectorAll('.resident .paw');return Math.sign(paws[0].getBoundingClientRect().top-paws[1].getBoundingClientRect().top)",
        );
        if (diff && !positions.has(diff))
          require("fs").writeFileSync(
            require("path").join(
              require("os").tmpdir(),
              "type-" + diff + ".png",
            ),
            (await a.webContents.capturePage()).toPNG(),
          );
        positions.add(diff);
        await new Promise((r) => setTimeout(r, 84));
      }
      assert(positions.has(-1) && positions.has(1));
      await run(a, "c.mode.value='浏览'");
      await wait(a, "!document.querySelector('.resident .keyboard')");
      console.log("PASS keyboard, alternating paws, sync and exit");
      app.exit(0);
      return;
    }
    if (process.argv.includes("--agent")) {
      const shot = async (name) => {
        await new Promise((r) => setTimeout(r, 700));
        require("fs").writeFileSync(
          require("path").join(require("os").tmpdir(), name + ".png"),
          (await a.webContents.capturePage()).toPNG(),
        );
      };
      a.showInactive();
      for (const w of [a, b]) await run(w, "c.mode.value='浏览'");
      await wait(a, "c.paired.value&&c.playable.value");
      await wait(b, "c.paired.value&&c.playable.value");
      const leader = (await run(a, "return c.d.pet.id<c.d.partner.id")) ? a : b;
      await run(leader, "return c.agentTick('yarn')");
      for (const w of [a, b]) await wait(w, "c.motion.value==='yarn'");
      await shot("agent-yarn");
      await run(a, "c.d.quiet=true");
      await wait(a, "!c.motion.value");
      await wait(b, "!c.paired.value&&!c.motion.value");
      await run(a, "return c.agentTick('pounce')");
      assert.equal(await run(a, "return c.motion.value"), "");
      await run(a, "c.d.quiet=false;c.mode.value='游戏'");
      await wait(a, "!c.playable.value");
      await run(
        a,
        "c.mode.value='浏览';c.d.notes.push({id:'test',title:'一起看电影',kind:'共同'})",
      );
      await wait(a, "c.playable.value");
      await run(a, "return c.agentTick('ticket')");
      await wait(
        a,
        "c.motion.value==='ticket'&&!document.querySelector('.quick')",
      );
      await shot("agent-ticket");
      await run(
        a,
        "const el=document.querySelector('.pet');el.dispatchEvent(new PointerEvent('pointerdown',{pointerId:1}));el.dispatchEvent(new PointerEvent('pointerup',{pointerId:1,bubbles:true}))",
      );
      await wait(a, "c.quick.value.includes('电影')&&!c.d.items.length");
      await run(a, "c.quick.value='明晚八点一起看电影'");
      await wait(a, "c.label.value==='约定'");
      await shot("agent-plan");
      await run(a, "document.querySelector('.assist').click()");
      await wait(
        a,
        "c.due.value.endsWith('T20:00')&&!c.d.items.length&&c.kind.value==='共同'",
      );
      await run(a, "c.openChat();c.quick.value='等你忙完再看'");
      await wait(a, "c.label.value==='休息后送'");
      await shot("agent-rest");
      await run(a, "document.querySelector('.assist').click()");
      await wait(a, "c.d.items.length===1&&c.d.items[0].when==='等 TA 休息'");
      console.log("Agent dual desktop passed");
      app.exit(0);
      return;
    }
    if (process.argv.includes("--poses")) {
      const snap = async (label, ms) => {
        await new Promise((r) => setTimeout(r, ms));
        require("fs").writeFileSync(
          require("path").join(
            require("os").tmpdir(),
            "walk-" + label + ".png",
          ),
          (await a.webContents.capturePage()).toPNG(),
        );
      };
      a.showInactive();
      await run(a, "c.mode.value='浏览'");
      await snap("pose", 500);
      await run(a, "c.animate('spin',1580)");
      await snap("side", 340);
      await snap("rear", 350);
      await run(a, "c.animate('lie',3800)");
      await snap("lie", 1100);
      await run(a, "c.animate('petting',1800)");
      await snap("pat", 680);
      await run(a, "document.querySelector('.bubble').click()");
      await snap("menu", 520);
      assert(await run(a, "return !document.querySelector('canvas')"));
      app.exit(0);
      return;
    }
    if (process.argv.includes("--walk")) {
      const pause = (n) => new Promise((r) => setTimeout(r, n));
      const shot = async (w, k) =>
        require("fs").writeFileSync(
          require("path").join(require("os").tmpdir(), "walk-" + k + ".png"),
          (await w.webContents.capturePage()).toPNG(),
        );
      const click = async (w, s, i = 0, delay = 460) => {
        const pos = await run(
          w,
          `let el=document.querySelectorAll('${s}')[${i}];if(!el)throw Error('${s} '+document.body.innerText);let r=el.getBoundingClientRect();let x=Math.round(r.x+r.width/2),y=Math.round(r.y+r.height/2);if(!el.contains(document.elementFromPoint(x,y)))throw Error('blocked ${s} '+document.elementFromPoint(x,y)?.outerHTML.slice(0,80));return {x,y}`,
        );
        for (const type of ["mouseMove", "mouseDown", "mouseUp"])
          w.webContents.sendInputEvent({
            type,
            ...pos,
            button: "left",
            clickCount: 1,
          });
        await pause(delay);
      };
      const type = async (w, s, t) => {
        await click(w, s, 0, 70);
        await w.webContents.insertText(t);
        await pause(120);
      };
      const menu = async (w, i) => {
        await click(w, ".bubble");
        await click(w, ".orbit>button", i);
      };
      for (const w of [a, b])
        await run(w, "c.mode.value='浏览';c.d.allow=false");
      a.showInactive();
      b.showInactive();
      await pause(650);
      const hoverPet = async (w) => {
        const p = { x: 62, y: 65, button: "left", clickCount: 1 };
        w.webContents.sendInputEvent({ type: "mouseMove", ...p });
        await pause(580);
        assert.equal(w.getBounds().width, 132);
        w.webContents.sendInputEvent({ type: "mouseDown", ...p });
        await wait(w, "document.querySelector('.fastbar')");
        w.webContents.sendInputEvent({ type: "mouseUp", ...p });
        await pause(320);
      };
      await hoverPet(a);
      await shot(a, "fastbar");
      await click(a, ".fastbar button", 1);
      await wait(
        b,
        "document.querySelector('.hugging')&&!document.querySelector('.nudge')",
      );
      await pause(1450);
      assert.equal(b.getBounds().width, 212);
      await shot(b, "reply");
      await click(b, ".gate");
      await wait(a, "document.querySelector('.resident.hug')");
      await menu(a, 2);
      await shot(a, "actions");
      await click(a, ".sheet>button", 1);
      await shot(b, "hug");
      await shot(a, "afterhug");
      await wait(a, "!document.querySelector('.sheet')");
      await menu(a, 2);
      await click(a, ".bubble", 0, 20);
      for (let i = 0; i < 6; i++) {
        const value = await run(
          a,
          "const s=document.querySelector('.sheet');return s?getComputedStyle(s).opacity:'gone'",
        );
        console.log("fade", i, value, a.getBounds().width);
        await shot(a, "exit" + i);
        await pause(28);
      }
      await pause(420);
      assert.equal(a.getBounds().width, 132);
      await click(a, ".bubble");
      await click(a, ".bubble", 0, 120);
      await shot(a, "arc-fade");
      await pause(390);
      assert.equal(a.getBounds().width, 132);
      await menu(a, 0);
      await wait(
        a,
        "document.activeElement === document.querySelector('.quick input')",
      );
      await a.webContents.insertText("下班一起吃饭吗？");
      await pause(120);
      await click(a, ".quick .primary");
      await shot(a, "sent");
      await wait(b, "document.querySelector('.letter')");
      await pause(1450);
      await shot(b, "received");
      assert.equal(b.getBounds().width, 212);
      await wait(
        b,
        "document.querySelector('.bubble.unread')&&!document.querySelector('.nudge')",
      );
      await click(b, ".gate");
      await wait(b, "!document.querySelector('.bubble.unread')");
      await wait(
        b,
        "document.querySelector('.thread')?.innerText.includes('下班一起吃饭吗')",
      );
      await click(b, ".bubble");
      await click(a, ".lift");
      await shot(a, "history");
      await click(a, ".lift");
      await click(a, ".bubble");
      await menu(a, 3);
      await wait(
        a,
        "document.activeElement===document.querySelector('.sheet input')",
      );
      await a.webContents.insertText("明天去看展");
      await wait(
        a,
        "document.querySelectorAll('.dates button')[1].classList.contains('active')",
      );
      await click(a, ".dates button", 2);
      await wait(
        a,
        "document.querySelectorAll('.dates button')[2].classList.contains('active')",
      );
      await click(a, ".dates button", 1);
      await shot(a, "dates");
      await click(a, ".sheet .primary");
      await shot(a, "saved");
      await wait(
        a,
        "document.querySelector('.resident.calendar')&&!document.querySelector('.nudge')",
      );
      await wait(
        b,
        "c.d.notes.some(n=>n.title==='明天去看展'&&n.date===new Date(Date.now()+86400000-new Date().getTimezoneOffset()*60000).toISOString().slice(0,10))",
      );
      await menu(a, 4);
      await shot(a, "home");
      assert.equal(a.getBounds().height, 510);
      assert(
        await run(
          a,
          "return !!document.querySelector('.room') && document.body.innerText.includes('猫窝')",
        ),
      );
      await click(a, ".tools button");
      await wait(b, "c.d.items.some(i=>i.kind==='water')");
      await click(a, ".tools button", 1);
      await type(a, "textarea", "咖啡在桌上");
      await click(a, ".shade .primary");
      await click(a, ".tools button", 2);
      await click(a, ".shade article>button");
      await shot(a, "gift");
      await shot(b, "peek");
      await pause(415);
      await shot(b, "reach");
      await pause(340);
      await shot(b, "flight");
      await pause(650);
      await shot(b, "gift-received");
      await wait(
        b,
        "document.querySelector('.resident.gift')&&!document.querySelector('.nudge')",
      );
      await click(a, ".dock button", 2);
      await shot(a, "calendar");
      await click(a, ".close", 0, 75);
      await shot(a, "closing");
      console.log("closing home", a.getBounds());
      await pause(500);
      await menu(b, 4);
      await shot(b, "other");
      await click(b, ".shelf");
      await shot(b, "collection");
      await click(b, ".shade .row button");
      await click(b, ".close");
      await menu(a, 1);
      await type(a, ".sheet input[placeholder]", "https://example.com");
      await shot(a, "later");
      await click(a, ".sheet .later");
      await wait(
        b,
        "c.shown.value.some(i=>i.when==='等 TA 休息'&&i.body==='https://example.com')",
      );
      await shot(a, "sendlink");
      await shot(b, "link");
      await pause(3500);
      await shot(a, "return");
      await pause(4800);
      assert.equal(b.getBounds().width, 132);
      await shot(b, "restored");
      const anchor = async (w) => {
        const r = w.getBounds();
        return run(
          w,
          "let b=document.querySelector('.resident').getBoundingClientRect();return [b.width,b.height,b.x+" +
            r.x +
            ",b.y+" +
            r.y +
            "]",
        );
      };
      const still = await anchor(b);
      await run(a, "c.visit()");
      await pause(685);
      await shot(a, "dive");
      assert(await run(b, "return !document.querySelector('.visitorLane')"));
      await wait(
        b,
        "document.querySelector('.guest')?.dataset.owner===c.d.partner.id",
      );
      assert(await run(a, "return !document.querySelector('.homeLane')"));
      await pause(480);
      await shot(b, "emerge");
      assert(
        await run(
          b,
          "return getComputedStyle(document.querySelector('.visitorLane .stride')).display!=='none'||matchMedia('(prefers-reduced-motion: reduce)').matches",
        ),
      );
      await pause(1160);
      assert.deepEqual(await anchor(b), still);
      await shot(b, "visit");
      await run(a, "c.returnNow()");
      await pause(500);
      assert(await run(a, "return !document.querySelector('.homeLane')"));
      await wait(b, "!c.guest.value&&!document.querySelector('.guest')");
      await wait(a, "!c.away.value&&document.querySelector('.resident')");
      // The incoming door closes before the transparent window shrinks.
      await wait(
        a,
        "window.innerWidth===132&&!document.querySelector('.passage')",
        27,
      );
      assert.equal(a.getBounds().width, 132);
      assert.equal(b.getBounds().width, 132);
      await run(b, "c.d.quiet=true");
      await run(a, "c.queue({body:'静默',when:'立即送'})");
      await wait(
        b,
        "c.shown.value.some(i=>i.body==='静默')&&document.querySelector('.bubble.unread')",
      );
      assert(
        await run(b, "return !document.querySelector('.nudge,.gate,.letter')"),
      );
      await click(a, ".resident", 0, 70);
      assert.equal(
        await run(a, "return c.d.items.some(i=>i.kind==='wave')"),
        false,
      );
      await click(a, ".resident", 0, 70);
      await wait(
        b,
        "c.d.items.filter(i=>i.kind==='wave'&&!i.shown).length===1",
      );
      await run(b, "c.d.quiet=false");
      await wait(b, "c.replyKind.value==='wave'");
      await click(b, ".reply-token");
      await wait(a, "c.replyKind.value==='wave'");
      console.log("PASS own pet, visit and return, silent delivery");
      console.log("PASS pointer walkthrough");
      app.exit(0);
      return;
    }
    assert.equal(a.getBounds().width, 132);
    await wait(a, "c.d.partner&&c.resident.value.id===c.d.pet.id");
    assert.equal(
      await run(a, "return c.d.partner.id"),
      await run(b, "return c.d.pet.id"),
    );
    await run(a, "c.show('陪伴')");
    await run(a, "c.mode.value='专注'");
    await wait(b, "c.other.value.state==='专注'");
    await run(
      b,
      "c.text.value='晚霞';c.file.value={name:'sample.bin',data:'AAECAw==',size:4};c.when.value='等 TA 休息';c.submit()",
    );
    await wait(b, "c.d.items[0]?.ok");
    assert.equal(await run(a, "return c.shown.value.length"), 0);
    await run(a, "c.mode.value='浏览';c.tick()");
    await wait(a, "c.shown.value[0]?.file.data==='AAECAw=='");
    await run(a, "c.visit()");
    await wait(b, "c.guest.value");
    await run(
      a,
      "c.kind.value='自己';c.note.value='私人';c.add();c.kind.value='共同';c.note.value='旅行';c.add()",
    );
    await wait(b, "c.d.notes[0]?.title==='旅行'");
    assert.equal(await run(b, "return c.d.notes.length"), 1);
    await run(a, "c.tab.value='递送'");
    await wait(a, "document.body.innerText.includes('晚霞')");
    await b.reload();
    await wait(a, "c.online.value&&c.other.value.name");
    await wait(b, "c?.d.notes.length===1&&c.online.value");
    await run(a, "c.text.value='重连';c.submit()");
    await wait(b, "c.shown.value.some(i=>i.body==='重连')");
    assert.equal(await run(a, "return c.shown.value.length"), 2);
    await run(a, "c.disconnect()");
    await wait(b, "!c.online.value");
    await run(b, "c.text.value='离线补发';c.submit()");
    await run(a, "c.connect()");
    await wait(a, "c.shown.value.filter(x=>x.body==='离线补发').length===1");
    await run(b, "c.until.value=Date.now()+60000");
    await run(a, "c.until.value=Date.now()+60000");
    await wait(a, "c.match.value");
    await run(a, "c.tab.value='陪伴';c.mode.value='编程'");
    await run(b, "c.mode.value='娱乐'");
    await wait(a, "c.other.value.state==='娱乐'");
    await run(a, "c.parcel.value=false;c.size(true)");
    await wait(
      a,
      "document.querySelectorAll('svg').length===1&&!document.querySelector('header')",
    );
    a.showInactive();
    await new Promise((r) => setTimeout(r, 1100));
    require("fs").writeFileSync(
      require("path").join(require("os").tmpdir(), "gebi-review.png"),
      (await a.webContents.capturePage()).toPNG(),
    );
    await run(a, "document.querySelector('.bubble').click()");
    await wait(a, "document.querySelectorAll('.orbit>button').length===5");
    await run(a, "document.querySelector('.orbit>button').click()");
    await wait(a, "document.querySelector('.quick input')");
    await run(
      a,
      "const i=document.querySelector('.quick input');i.value='聊天框测试';i.dispatchEvent(new Event('input'));document.querySelector('.quick form').requestSubmit()",
    );
    await wait(b, "c.shown.value.some(i=>i.body==='聊天框测试')");
    await new Promise((r) => setTimeout(r, 500));
    require("fs").writeFileSync(
      require("path").join(require("os").tmpdir(), "gebi-chat.png"),
      (await a.webContents.capturePage()).toPNG(),
    );
    await run(a, "document.querySelector('.bubble').click()");
    await wait(a, "!document.querySelector('.quick')");
    const snap = async (name) => {
      await new Promise((r) => setTimeout(r, 450));
      require("fs").writeFileSync(
        require("path").join(require("os").tmpdir(), "gebi-" + name + ".png"),
        (await a.webContents.capturePage()).toPNG(),
      );
    };
    await run(
      a,
      "c.parcel.value=false;document.querySelector('.bubble').click();queueMicrotask(()=>document.querySelector('.orbit>button').click())",
    );
    await wait(
      a,
      "document.querySelector('.compact')&&!document.querySelector('.thread')",
    );
    await snap("bar");
    assert.equal(a.getBounds().height, 201);
    await run(a, "document.querySelector('.lift').click()");
    await wait(a, "document.querySelector('.thread')");
    await snap("expanded");
    await run(a, "document.querySelector('.quick .row button').click()");
    await wait(a, "document.querySelector('.cottage')");
    await run(
      a,
      "c.memory('water','小林给花浇了水');c.memory('note','小林 留言：窗台上有新芽了')",
    );
    await wait(b, "c.d.items.some(i=>i.kind==='water')");
    await run(b, "c.memory('gift','小周 留下了 ☕ 咖啡')");
    await wait(a, "c.d.items.some(i=>i.kind==='gift')");
    await snap("home");
    await run(a, "document.querySelector('.mineCat').click()");
    await snap("outfit");
    await run(
      a,
      "document.querySelectorAll('.swatch')[3].click();document.querySelector('.shade .primary').click()",
    );
    await wait(
      b,
      "c.d.partner.coat==='#a2c9b7'&&c.resident.value.id===c.d.pet.id",
    );
    await run(a, "c.touch()");
    await run(a, "c.touchPeer()");
    await run(b, "c.touchPeer()");
    for (const w of [a, b])
      await wait(w, "c.d.items.filter(i=>i.kind==='match').length===1");
    for (const [i, key] of [
      "聊天",
      "递送",
      "陪伴",
      "备忘",
      "回顾",
      "配对",
    ].entries()) {
      await run(a, "c.show('" + key + "')");
      await wait(
        a,
        "document.querySelector('.back')&&document.querySelector('section')",
      );
      await snap("page" + i);
      await run(a, "document.querySelector('.back').click()");
    }
    await run(a, "document.querySelector('.close').click()");
    await wait(a, "document.querySelector('.resident')");
    await run(a, "document.querySelector('.bubble').click()");
    await snap("arc");
    for (let j = 1; j < 4; j++) {
      await run(
        a,
        "document.querySelectorAll('.orbit>button')[" + j + "].click()",
      );
      await wait(
        a,
        "document.querySelector('.sheet')&&!document.querySelector('header')",
      );
      await snap("sheet" + j);
      await run(a, "document.querySelector('.bubble').click()");
      await wait(a, "!document.querySelector('.sheet')");
      await run(a, "document.querySelector('.bubble').click()");
    }
    await run(a, "document.querySelector('[data-go=主页]').click()");
    await wait(a, "document.querySelector('.cottage')");
    a.close();
    await wait(a, "document.querySelector('.resident')");
    await run(a, "return window.desk('hide')");
    assert(!a.isVisible());
    await run(a, "return window.desk('restore')");
    assert(a.isVisible());
    await run(a, "c.rest()");
    await wait(a, "document.querySelector('.resident.snooze')");
    await run(a, "c.rest();c.stroll()");
    await wait(a, "c.roaming.value&&!c.sleeping.value");
    await run(
      a,
      "c.stroll();const d=new DataTransfer();d.items.add(new File(['test'],'photo.txt'));document.querySelector('main').dispatchEvent(new DragEvent('drop',{dataTransfer:d}))",
    );
    await wait(a, "c.file.value?.name==='photo.txt'");
    const count = await run(a, "return c.d.items.length");
    await run(
      a,
      "const d=new DataTransfer();d.setData('text/uri-list','https://example.org/');document.querySelector('main').dispatchEvent(new DragEvent('drop',{dataTransfer:d}))",
    );
    await wait(
      a,
      "!c.file.value&&c.text.value==='https://example.org/'&&document.querySelector('.sheet')",
    );
    assert.equal(await run(a, "return c.d.items.length"), count);
    await run(
      a,
      "c.show('备忘');c.chosen.value='2027-02-01';c.compose();c.kind.value='共同';c.note.value='一起看电影';c.add()",
    );
    await wait(
      b,
      "c.d.notes.some(n=>n.title==='一起看电影'&&n.date==='2027-02-01')",
    );
    for (const w of [a, b])
      await run(w, "c.mode.value='办公';c.d.share=true;c.d.visits=true");
    for (const w of [a, b])
      await wait(w, "c.other.value.state==='办公'&&c.other.value.visits");
    for (const w of [a, b]) await run(w, "c.forceTimers()");
    for (const w of [a, b])
      await wait(
        w,
        "c.d.items.filter(i=>i.kind==='sun').length===1&&!c.guest.value&&!c.away.value",
      );
    for (const w of [a, b]) {
      w.showInactive();
      await run(w, "c.readMail();c.size(true);c.mode.value='浏览'");
    }
    // The previous mutual pat leaves an optional reply on the desktop for 12 seconds.
    for (const w of [a, b]) await wait(w, "c.other.value.available", 200);
    for (const w of [a, b]) await run(w, "c.forceTimers()");
    for (const w of [a, b]) await wait(w, "c.guest.value||c.away.value");
    await run(b, "c.disconnect()");
    await wait(
      a,
      "!c.online.value&&c.resident.value.id===c.d.pet.id&&!c.guest.value&&!c.away.value",
    );
    console.log("PASS legacy note, shared focus, visit, offline identity");
    console.log(
      "PASS home, compact chat, expand, close, tray, electron clients",
    );
    app.exit(0);
  } catch (e) {
    console.error(e);
    app.exit(1);
  }
};

const assert = require("node:assert/strict");
module.exports = async (a, b, app) => {
  const run = (w, expr) =>
    w.webContents.executeJavaScript(
      "(()=>{const c=window.check;" + expr + "})()",
    );
  const wait = async (w, expr) => {
    for (let i = 0; i < 80; i++) {
      if (await run(w, "return " + expr)) return;
      await new Promise((r) => setTimeout(r, 100));
    }
    throw Error(expr);
  };
  try {
    await wait(a, "c?.online.value&&c.other.value.name");
    await wait(b, "c?.online.value");
    await wait(
      a,
      "document.querySelectorAll('svg').length===1&&!document.body.innerText.trim()",
    );
    assert.equal(a.getBounds().width, 132);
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
    await wait(a, "document.querySelectorAll('.orbit>button').length===7");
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
    await wait(a, "document.querySelectorAll('.tiles button').length===6");
    await snap("home");
    for (let i = 0; i < 6; i++) {
      await run(
        a,
        "document.querySelectorAll('.tiles button')[" + i + "].click()",
      );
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
    for (let j = 1; j < 6; j++) {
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
      await run(a, "document.querySelector('.bubble').click()");
    }
    await run(a, "document.querySelector('[data-go=主页]').click()");
    await wait(a, "document.querySelector('.tiles')");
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
    console.log(
      "PASS home, compact chat, expand, close, tray, electron clients",
    );
    app.exit(0);
  } catch (e) {
    console.error(e);
    app.exit(1);
  }
};

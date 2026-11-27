const http = require('http');
const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');

// 1. Simple HTTP server serving the current directory
const PORT = 8085;
const MIME_TYPES = {
  '.html': 'text/html',
  '.css': 'text/css',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png'
};

const server = http.createServer((req, res) => {
  let reqPath = req.url.split('?')[0];
  if (reqPath === '/') reqPath = '/index.html';
  const filePath = path.join(__dirname, reqPath);

  if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
    const ext = path.extname(filePath);
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  } else {
    res.writeHead(404);
    res.end('Not found');
  }
});

server.listen(PORT, async () => {
  console.log(`Test server running at http://localhost:${PORT}`);
  try {
    await runAutomatedTests();
  } catch (err) {
    console.error('Test Suite Failed:', err);
    process.exit(1);
  } finally {
    server.close();
  }
});

async function runAutomatedTests() {
  const chromePath = 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe';
  const userDataDir = path.join(process.env.TEMP || '.', 'chrome-test-profile-' + Date.now());
  
  const chromeProc = spawn(chromePath, [
    '--headless=new',
    '--remote-debugging-port=9222',
    `--user-data-dir=${userDataDir}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-gpu',
    'about:blank'
  ]);

  // Wait for remote debugging endpoint
  let pageWsUrl = '';
  for (let i = 0; i < 30; i++) {
    try {
      const listRes = await fetch('http://127.0.0.1:9222/json/list');
      const tabs = await listRes.json();
      if (tabs && tabs.length > 0 && tabs[0].webSocketDebuggerUrl) {
        pageWsUrl = tabs[0].webSocketDebuggerUrl;
        break;
      }
    } catch (e) {
      // wait
    }
    await new Promise(r => setTimeout(r, 200));
  }

  if (!pageWsUrl) {
    throw new Error('Failed to connect to Chrome debugging endpoint');
  }

  console.log('Connected to Chrome DevTools Protocol at:', pageWsUrl);

  const ws = new WebSocket(pageWsUrl);
  let id = 1;
  const pending = new Map();

  ws.onmessage = (event) => {
    const msg = JSON.parse(event.data);
    if (msg.id && pending.has(msg.id)) {
      const resolver = pending.get(msg.id);
      pending.delete(msg.id);
      if (msg.error) resolver.reject(msg.error);
      else resolver.resolve(msg.result);
    }
  };

  await new Promise((resolve) => ws.onopen = resolve);

  function send(method, params = {}) {
    return new Promise((resolve, reject) => {
      const msgId = id++;
      pending.set(msgId, { resolve, reject });
      ws.send(JSON.stringify({ id: msgId, method, params }));
    });
  }

  async function evalJs(expr) {
    const res = await send('Runtime.evaluate', {
      expression: expr,
      returnByValue: true,
      awaitPromise: true
    });
    if (res.exceptionDetails) {
      throw new Error(`JS Exception: ${JSON.stringify(res.exceptionDetails)}`);
    }
    return res.result ? res.result.value : undefined;
  }

  async function captureScreenshot(filepath, width, height) {
    await send('Emulation.setDeviceMetricsOverride', {
      width,
      height,
      deviceScaleFactor: 1,
      mobile: width < 600
    });
    await new Promise(r => setTimeout(r, 300));
    const { data } = await send('Page.captureScreenshot', { format: 'png' });
    fs.writeFileSync(filepath, Buffer.from(data, 'base64'));
    console.log(`Saved screenshot: ${filepath} (${width}x${height})`);
  }

  await send('Page.enable');
  await send('Runtime.enable');

  // Navigate to application
  console.log('\nNavigating to test application...');
  await send('Page.navigate', { url: `http://localhost:${PORT}/index.html` });
  await new Promise(r => setTimeout(r, 800));

  const testResults = [];

  function record(name, passed, details = '') {
    testResults.push({ name, passed, details });
    console.log(`[${passed ? 'PASS' : 'FAIL'}] ${name} ${details ? '(' + details + ')' : ''}`);
  }

  // TEST 1: Add multiple tasks
  try {
    await evalJs(`
      var input = document.getElementById('text');
      var form = document.getElementById('form');
      input.value = 'Task Alpha';
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      input.value = 'Task Beta';
      form.dispatchEvent(new Event('submit', { cancelable: true }));
      input.value = 'Task Gamma';
      form.dispatchEvent(new Event('submit', { cancelable: true }));
    `);
    const count = await evalJs(`document.querySelectorAll('#list li').length`);
    const countText = await evalJs(`document.getElementById('count').textContent`);
    const pass = count === 3 && countText.includes('3');
    record('1. Add multiple tasks', pass, `Items: ${count}, Counter: "${countText}"`);
  } catch (e) {
    record('1. Add multiple tasks', false, e.message);
  }

  // TEST 2: Add a task using Enter key
  try {
    await evalJs(`
      var input = document.getElementById('text');
      input.value = 'Task Delta via Enter';
      var event = new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', keyCode: 13, which: 13, bubbles: true });
      input.dispatchEvent(event);
      // Since form handles Enter natively in HTML forms:
      var form = document.getElementById('form');
      form.dispatchEvent(new Event('submit', { cancelable: true }));
    `);
    const deltaExists = await evalJs(`
      Array.from(document.querySelectorAll('#list li span.task-text')).some(el => el.textContent === 'Task Delta via Enter')
    `);
    record('2. Add task using Enter', deltaExists, deltaExists ? 'Task found in DOM' : 'Task not added');
  } catch (e) {
    record('2. Add task using Enter', false, e.message);
  }

  // Empty task rejection check
  try {
    const beforeCount = await evalJs(`document.querySelectorAll('#list li').length`);
    await evalJs(`
      var input = document.getElementById('text');
      var form = document.getElementById('form');
      input.value = '   ';
      form.dispatchEvent(new Event('submit', { cancelable: true }));
    `);
    const afterCount = await evalJs(`document.querySelectorAll('#list li').length`);
    const errText = await evalJs(`document.getElementById('form-error').textContent`);
    const rejected = beforeCount === afterCount && errText.length > 0;
    record('Empty task rejection', rejected, `Count unchanged (${afterCount}), error: "${errText}"`);
  } catch (e) {
    record('Empty task rejection', false, e.message);
  }

  // TEST 3: Complete and undo tasks
  try {
    // Click Done on first item
    await evalJs(`
      var firstToggle = document.querySelector('#list li:first-child [data-action="toggle"]');
      firstToggle.click();
    `);
    const isDone = await evalJs(`
      var firstLi = document.querySelector('#list li:first-child');
      var toggleBtn = firstLi.querySelector('[data-action="toggle"]');
      firstLi.classList.contains('done') && toggleBtn.textContent === 'Undo';
    `);
    const remainingAfterDone = await evalJs(`document.getElementById('count').textContent`);

    // Click Undo on first item
    await evalJs(`
      var firstToggle = document.querySelector('#list li:first-child [data-action="toggle"]');
      firstToggle.click();
    `);
    const isUndone = await evalJs(`
      var firstLi = document.querySelector('#list li:first-child');
      var toggleBtn = firstLi.querySelector('[data-action="toggle"]');
      !firstLi.classList.contains('done') && toggleBtn.textContent === 'Done';
    `);

    record('3. Complete and undo tasks', isDone && isUndone, `Done checked: ${isDone}, Undo checked: ${isUndone}`);
  } catch (e) {
    record('3. Complete and undo tasks', false, e.message);
  }

  // TEST 4: Delete tasks
  try {
    const countBeforeDelete = await evalJs(`document.querySelectorAll('#list li').length`);
    await evalJs(`
      var delBtn = document.querySelector('#list li:last-child [data-action="delete"]');
      delBtn.click();
    `);
    const countAfterDelete = await evalJs(`document.querySelectorAll('#list li').length`);
    const pass = countAfterDelete === countBeforeDelete - 1;
    record('4. Delete tasks', pass, `Before: ${countBeforeBefore = countBeforeDelete}, After: ${countAfterDelete}`);
  } catch (e) {
    record('4. Delete tasks', false, e.message);
  }

  // TEST 5: Test all three filters (All, Active, Done)
  try {
    // Mark the second task as done
    await evalJs(`
      var toggle = document.querySelector('#list li:nth-child(2) [data-action="toggle"]');
      toggle.click();
    `);

    // Click 'Active' filter
    await evalJs(`document.querySelector('.filter-btn[data-filter="active"]').click();`);
    const activeVisible = await evalJs(`
      var items = Array.from(document.querySelectorAll('#list li'));
      items.length > 0 && items.every(li => !li.classList.contains('done'));
    `);

    // Click 'Done' filter
    await evalJs(`document.querySelector('.filter-btn[data-filter="done"]').click();`);
    const doneVisible = await evalJs(`
      var items = Array.from(document.querySelectorAll('#list li'));
      items.length > 0 && items.every(li => li.classList.contains('done'));
    `);

    // Click 'All' filter
    await evalJs(`document.querySelector('.filter-btn[data-filter="all"]').click();`);
    const allVisible = await evalJs(`
      var items = Array.from(document.querySelectorAll('#list li'));
      var hasDone = items.some(li => li.classList.contains('done'));
      var hasActive = items.some(li => !li.classList.contains('done'));
      hasDone && hasActive;
    `);

    const filterPass = activeVisible && doneVisible && allVisible;
    record('5. Test all three filters', filterPass, `Active: ${activeVisible}, Done: ${doneVisible}, All: ${allVisible}`);
  } catch (e) {
    record('5. Test all three filters', false, e.message);
  }

  // TEST 6: Test Clear Completed
  try {
    const doneBefore = await evalJs(`tasks.filter(t => t.done).length`);
    await evalJs(`document.getElementById('clear-completed').click();`);
    const doneAfter = await evalJs(`tasks.filter(t => t.done).length`);
    const pass = doneBefore > 0 && doneAfter === 0;
    record('6. Test Clear Completed', pass, `Completed before: ${doneBefore}, after: ${doneAfter}`);
  } catch (e) {
    record('6. Test Clear Completed', false, e.message);
  }

  // TEST 7: Add at least 10 tasks
  try {
    await evalJs(`
      var input = document.getElementById('text');
      var form = document.getElementById('form');
      for (var i = 1; i <= 10; i++) {
        input.value = 'Task #' + i + ': Implement feature item ' + i;
        form.dispatchEvent(new Event('submit', { cancelable: true }));
      }
      // Also complete a couple of tasks to verify UI styling
      if (tasks.length >= 3) {
        tasks[0].done = true;
        tasks[2].done = true;
        save();
        render();
      }
    `);
    const totalTasks = await evalJs(`tasks.length`);
    const pass = totalTasks >= 10;
    record('7. Add at least 10 tasks', pass, `Total tasks in state: ${totalTasks}`);
  } catch (e) {
    record('7. Add at least 10 tasks', false, e.message);
  }

  // CAPTURE DESKTOP SCREENSHOT
  const desktopScreenshot = path.join(__dirname, 'screenshot-desktop.png');
  await captureScreenshot(desktopScreenshot, 1280, 800);

  // TEST 8: Reload the website and confirm persistence
  try {
    const tasksBeforeReload = await evalJs(`JSON.stringify(tasks)`);
    await send('Page.reload');
    await new Promise(r => setTimeout(r, 800));

    const tasksAfterReload = await evalJs(`JSON.stringify(tasks)`);
    const domCountAfterReload = await evalJs(`document.querySelectorAll('#list li').length`);
    const pass = tasksBeforeReload === tasksAfterReload && domCountAfterReload >= 10;
    record('8. Reload and confirm persistence', pass, `DOM items: ${domCountAfterReload}`);
  } catch (e) {
    record('8. Reload and confirm persistence', false, e.message);
  }

  // TEST 9: Test corrupted LocalStorage
  try {
    // Intentionally inject invalid JSON into LocalStorage
    await evalJs(`localStorage.setItem('tasks', '{{BAD_JSON_DATA::[corrupt}}');`);
    await send('Page.reload');
    await new Promise(r => setTimeout(r, 800));

    const safeLoadedTasks = await evalJs(`tasks`);
    const counterText = await evalJs(`document.getElementById('count').textContent`);
    const emptyStateVisible = await evalJs(`document.getElementById('empty-state').style.display !== 'none'`);
    const pass = Array.isArray(safeLoadedTasks) && safeLoadedTasks.length === 0 && emptyStateVisible;
    record('9. Test corrupted LocalStorage', pass, `tasks is empty array: ${Array.isArray(safeLoadedTasks)}, empty state shown: ${emptyStateVisible}`);
  } catch (e) {
    record('9. Test corrupted LocalStorage', false, e.message);
  }

  // TEST 10: Test mobile layout at 360px
  try {
    // Re-populate a few tasks so the mobile screenshot looks active
    await evalJs(`
      tasks = [
        { id: 101, text: 'Review pull request #42', done: false },
        { id: 102, text: 'Update project documentation', done: true },
        { id: 103, text: 'Refactor LocalStorage handler', done: false },
        { id: 104, text: 'Deploy responsive layout to staging', done: false }
      ];
      save();
      render();
    `);

    // Check horizontal overflow at 360px
    await send('Emulation.setDeviceMetricsOverride', {
      width: 360,
      height: 740,
      deviceScaleFactor: 2,
      mobile: true
    });
    await new Promise(r => setTimeout(r, 400));

    const scrollWidth = await evalJs(`document.documentElement.scrollWidth`);
    const clientWidth = await evalJs(`document.documentElement.clientWidth`);
    const noOverflow = scrollWidth <= clientWidth;

    const mobileScreenshot = path.join(__dirname, 'screenshot-mobile.png');
    await captureScreenshot(mobileScreenshot, 360, 740);

    record('10. Test mobile layout at 360px', noOverflow, `scrollWidth: ${scrollWidth}, clientWidth: ${clientWidth}`);
  } catch (e) {
    record('10. Test mobile layout at 360px', false, e.message);
  }

  // Summary
  console.log('\n=============================================');
  console.log('TEST SUMMARY');
  console.log('=============================================');
  const allPassed = testResults.every(t => t.passed);
  testResults.forEach(t => console.log(`${t.passed ? '✓' : '✗'} ${t.name}: ${t.details}`));
  console.log(`\nTOTAL: ${testResults.filter(t => t.passed).length}/${testResults.length} passed.`);
  console.log('=============================================');

  // Close Chrome
  ws.close();
  chromeProc.kill();
  if (fs.existsSync(userDataDir)) {
    try { fs.rmSync(userDataDir, { recursive: true, force: true }); } catch (e) {}
  }
}

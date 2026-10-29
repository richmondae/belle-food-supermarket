/* "Ask Belle": the shopping helper. The server answers (keyword search, or real AI if you add a key). */

function initChat() {
  const wrap = document.createElement('div');
  wrap.innerHTML = `
    <div class="chat" id="chatBox" role="dialog" aria-label="Belle assistant" hidden>
      <div class="chat-msgs" id="chatMsgs">
        <div class="msg belle">Hi! Tell me what you need, for example “rice” or “baby wipes”, and I will find it for you.</div>
      </div>
      <form class="chat-form" id="chatForm">
        <input id="chatInput" placeholder="Ask Belle…" aria-label="Message" autocomplete="off" maxlength="300">
        <button class="btn" id="chatSend">Send</button>
      </form>
    </div>
    <button class="btn chat-toggle" id="chatToggle">✨ Ask Belle</button>`;
  document.body.appendChild(wrap);

  const msgs = $('#chatMsgs');
  const addMsg = (cls, html) => {
    const d = document.createElement('div');
    d.className = `msg ${cls}`;
    d.innerHTML = html;
    msgs.appendChild(d);
    msgs.scrollTop = msgs.scrollHeight;
    return d;
  };

  $('#chatToggle').addEventListener('click', () => { $('#chatBox').hidden = !$('#chatBox').hidden; });

  $('#chatForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const input = $('#chatInput');
    const q = input.value.trim();
    if (!q) return;
    input.value = '';
    addMsg('you', esc(q));
    $('#chatSend').disabled = true;
    const waiting = addMsg('belle muted', 'Looking…');
    try {
      const reply = await api('/api/ai/chat', { method: 'POST', body: { message: q } });
      waiting.className = 'msg belle';
      waiting.innerHTML = `<div>${esc(reply.reply)}</div>` + reply.products.map((p) =>
        `<a class="msg-product" href="${pageLink('product', `?slug=${encodeURIComponent(p.slug)}`)}">${esc(p.name)} <b>${formatNaira(p.price_kobo)}</b></a>`).join('');
    } catch (err) {
      waiting.className = 'msg belle';
      waiting.textContent = err.message || 'Sorry, I am having trouble right now. You can still search the shop.';
    } finally {
      $('#chatSend').disabled = false;
      msgs.scrollTop = msgs.scrollHeight;
    }
  });
}

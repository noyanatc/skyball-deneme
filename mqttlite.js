// Tiny MQTT 3.1.1 client over a secure WebSocket: connect, subscribe, publish (QoS 0), keep-alive.
// Used only as a relay when two phones cannot reach each other directly (each on its own mobile data).
(function () {
  const te = new TextEncoder(), td = new TextDecoder();
  const vlen = n => { const o = []; do { let b = n % 128; n = Math.floor(n / 128); if (n > 0) b |= 128; o.push(b) } while (n > 0); return o };
  const str = s => { const b = te.encode(s); return [b.length >> 8, b.length & 255, ...b] };
  const pkt = (h, body) => new Uint8Array([h, ...vlen(body.length), ...body]);
  function connect(url, opts = {}) {
    return new Promise((res, rej) => {
      let ws; try { ws = new WebSocket(url, ['mqtt']) } catch (e) { return rej(e) }
      ws.binaryType = 'arraybuffer';
      const cid = (opts.clientId || 'skb') + Math.random().toString(36).slice(2, 10), ka = opts.keepalive || 30;
      const c = { url, ws, handlers: [], closed: false, onclose: null, pid: 1 };
      let buf = new Uint8Array(0), ok = false, kt = null;
      const to = setTimeout(() => { if (!ok) { try { ws.close() } catch (e) { } rej(new Error('mqtt timeout')) } }, opts.timeout || 6000);
      ws.onopen = () => { ws.send(pkt(0x10, [...str('MQTT'), 4, 2, ka >> 8, ka & 255, ...str(cid)])) };
      ws.onerror = () => { if (!ok) { clearTimeout(to); rej(new Error('mqtt error')) } };
      ws.onclose = () => { clearInterval(kt); c.closed = true; if (!ok) { clearTimeout(to); rej(new Error('mqtt closed')) } else if (c.onclose) c.onclose() };
      ws.onmessage = ev => {
        const d = new Uint8Array(ev.data), nb = new Uint8Array(buf.length + d.length); nb.set(buf); nb.set(d, buf.length); buf = nb;
        for (;;) {
          if (buf.length < 2) break; let mul = 1, len = 0, i = 1, b;
          do { if (i >= buf.length) return; b = buf[i++]; len += (b & 127) * mul; mul *= 128 } while (b & 128);
          if (buf.length < i + len) break;
          const type = buf[0] >> 4, qos = (buf[0] >> 1) & 3, body = buf.subarray(i, i + len); buf = buf.slice(i + len);
          if (type === 2) { ok = true; clearTimeout(to); if (body[1] !== 0) { rej(new Error('mqtt refused')); try { ws.close() } catch (e) { } return } kt = setInterval(() => { if (ws.readyState === 1) try { ws.send(new Uint8Array([0xc0, 0])) } catch (e) { } }, ka * 500); res(c) }
          else if (type === 3) { const tl = (body[0] << 8) | body[1]; const topic = td.decode(body.subarray(2, 2 + tl)); let p = 2 + tl; if (qos > 0) p += 2; const msg = td.decode(body.subarray(p)); for (const h of c.handlers) try { h(topic, msg) } catch (e) { console.warn(e) } }
        }
      };
      c.subscribe = topic => { if (ws.readyState !== 1) return; const id = c.pid++ & 0xffff || 1; ws.send(pkt(0x82, [id >> 8, id & 255, ...str(topic), 0])) };
      c.publish = (topic, msg) => { if (c.closed || ws.readyState !== 1) return false; ws.send(pkt(0x30, [...str(topic), ...te.encode(msg)])); return true };
      c.onMessage = h => c.handlers.push(h);
      c.end = () => { c.closed = true; clearInterval(kt); try { if (ws.readyState === 1) ws.send(new Uint8Array([0xe0, 0])); ws.close() } catch (e) { } };
    });
  }
  window.MqttLite = { connect };
})();

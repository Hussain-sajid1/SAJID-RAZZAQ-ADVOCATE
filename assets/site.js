(() => {
  const $ = (s, e = document) => e.querySelector(s), $$ = (s, e = document) => [...e.querySelectorAll(s)];
  const WA = '923067004088', root = document.documentElement, fly = root.classList.contains('fly');

  // Opening flight: fade each chapter in and out along the scroll
  const flight = $('#top'), stage = $('.stage'), nav = $('#nav'), bar = $('.bar'), parts = $$('[data-from]'), clamp = x => Math.min(1, Math.max(0, x));
  let flightH = 1, stageH = 1; // measured once per resize, never while scrolling
  function scroll() {
    const y = scrollY, vh = stageH, p = clamp(y / Math.max(1, flightH - stageH)), bottom = flightH - y;
    nav.classList.toggle('past', y > vh * .5); nav.classList.toggle('light', bottom < 72); bar.classList.toggle('up', bottom < vh * .5);
    if (!fly) return;
    let scrim = 0;
    for (const el of parts) {
      const f = +el.dataset.from, t = +el.dataset.to, hero = f === 0, o = Math.min(hero ? 1 : clamp((p - f + .04) / .05), clamp((t + .04 - p) / .05));
      if (hero) { const k = clamp(p / .15); el.style.opacity = clamp(1.4 - k * 1.6); el.style.transform = `translateY(${-k * 8}vh)`; }
      else { el.style.opacity = o; el.style.transform = `translateY(${(1 - o) * (p < f ? 28 : -28)}px)`; scrim = Math.max(scrim, o); }
      el.style.visibility = o > .01 ? 'visible' : 'hidden';
    }
    stage.style.setProperty('--scrim', scrim);
  }
  let q = 0; addEventListener('scroll', () => { q ||= requestAnimationFrame(() => { q = 0; scroll(); }); }, { passive: true });
  const measure = () => { flightH = flight.offsetHeight; stageH = fly ? stage.offsetHeight : innerHeight; scroll(); };
  new ResizeObserver(measure).observe(flight); new ResizeObserver(measure).observe(stage); measure();

  $('[data-year]').textContent = new Date().getFullYear();

  // Case finder. Edit the cases and papers here:
  // [button, heading, what he handles, words used in the WhatsApp message, papers]
  const CASES = [
    ['Arrest or FIR', 'Criminal cases', 'Bail, police investigations, trials and appeals, for the accused or the complainant.', 'a criminal case', ['Copy of the FIR', 'CNIC of the person involved', 'Any court notice or summons', 'Bail order, if there is one']],
    ['Property or money', 'Civil cases', 'Land and property disputes, unpaid money, broken agreements, stay orders.', 'a civil case', ['Fard or registry', 'The agreement or receipts', 'Any legal or court notice', 'CNIC']],
    ['Marriage or family', 'Family cases', 'Divorce and khula, custody, maintenance, dower and inheritance.', 'a family case', ['Nikahnama', 'CNICs', 'Children’s B-forms', 'Death certificate, for inheritance']],
    ['Business or company', 'Company cases', 'Setting up a company, contracts, compliance and commercial disputes.', 'a company matter', ['The contract in question', 'Company registration papers', 'Letters or emails with the other side', 'Any notice received']],
    ['Advice before signing', 'Legal advice', 'An opinion on a document or a decision before you commit to it.', 'legal advice', ['The document', 'The date you must decide by', 'A list of your questions']]];
  const list = $('.kinds'), file = $('#file'), sheet = $('.sheet');
  list.innerHTML = CASES.map((c, i) => `<button role="tab" id="k${i}" aria-controls="file" type="button">${c[0]}</button>`).join('');
  const tabs = $$('button', list);
  function link(c) {
    const say = $('.say', sheet), other = $('.other', sheet).checked; say.hidden = !other;
    const have = $$('input:checked:not(.other)', sheet).map(x => x.value); if (other) have.push(say.value.trim() ? 'Other: ' + say.value.trim() : 'Other');
    $('a', sheet).href = `https://wa.me/${WA}?text=` + encodeURIComponent(`Assalam o Alaikum. I would like to speak to Sajid Razzaq about ${c[3]}.` + (have.length ? '\n\nI have these papers:\n' + have.map(h => '- ' + h).join('\n') : ''));
  }
  function pick(i, move) {
    const c = CASES[i]; tabs.forEach((t, j) => { t.setAttribute('aria-selected', i === j); t.tabIndex = i === j ? 0 : -1; });
    file.setAttribute('aria-labelledby', 'k' + i);
    sheet.innerHTML = `<h3>${c[1]}</h3><p>${c[2]}</p><h4>Papers that help at the first meeting</h4>${c[4].map(x => `<label><input type="checkbox" value="${x}">${x}</label>`).join('')}<label><input type="checkbox" class="other">Other</label><input class="say" type="text" maxlength="200" aria-label="Write your other papers or details" placeholder="Write it here" hidden><a class="btn" target="_blank" rel="noopener">Send on WhatsApp</a>`;
    link(c); sheet.oninput = () => link(c); $('.other', sheet).addEventListener('change', e => { link(c); if (e.target.checked) $('.say', sheet).focus(); });
    if (move) { file.classList.remove('turn'); void file.offsetWidth; file.classList.add('turn'); if (innerWidth <= 860 && move === 'tap') file.scrollIntoView({ block: 'center', behavior: fly ? 'smooth' : 'auto' }); }
  }
  tabs.forEach((t, i) => {
    t.onclick = () => pick(i, 'tap');
    t.onkeydown = e => { const d = { ArrowDown: 1, ArrowRight: 1, ArrowUp: -1, ArrowLeft: -1 }[e.key]; if (d) { e.preventDefault(); const n = (i + d + tabs.length) % tabs.length; tabs[n].focus(); pick(n, 'key'); } };
  });
  pick(0);
})();

// QuickInvite by SWC - app logic
(function(){
  const els = {
    title: document.getElementById('title'),
    startDate: document.getElementById('startDate'),
    startTime: document.getElementById('startTime'),
    endDate: document.getElementById('endDate'),
    endTime: document.getElementById('endTime'),
    allDay: document.getElementById('allDay'),
    location: document.getElementById('location'),
    description: document.getElementById('description'),
    attendees: document.getElementById('attendees'),
    tz: document.getElementById('tz'),
    icsPreview: document.getElementById('icsPreview'),
    btnGenerate: document.getElementById('btnGenerate'),
    btnCopy: document.getElementById('btnCopy'),
    btnGCal: document.getElementById('btnGCal'),
    btnSave: document.getElementById('btnSave'),
    templateList: document.getElementById('templateList'),
  };

  const state = {
    tz: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Singapore'
  };

  function pad(n){ return n.toString().padStart(2,'0'); }
  function toUTCString(dt){
    // dt is a Date in local time
    return dt.getUTCFullYear().toString() +
           pad(dt.getUTCMonth()+1) +
           pad(dt.getUTCDate()) + 'T' +
           pad(dt.getUTCHours()) +
           pad(dt.getUTCMinutes()) +
           pad(dt.getUTCSeconds()) + 'Z';
  }

  function parseLocalDateTime(dateStr, timeStr){
    if(!dateStr) return null;
    if(!timeStr) timeStr = '00:00';
    const [y,m,d] = dateStr.split('-').map(Number);
    const [hh,mm] = timeStr.split(':').map(Number);
    return new Date(y, m-1, d, hh, mm, 0);
  }

  function nextDay(dateStr){
    const [y,m,d] = dateStr.split('-').map(Number);
    const dt = new Date(y, m-1, d);
    dt.setDate(dt.getDate()+1);
    return dt;
  }

  function buildICSText(values){
    const uid = cryptoRandom();
    const stamp = toUTCString(new Date());
    const title = esc(values.title || 'Untitled');
    const description = esc(values.description || '');
    const location = esc(values.location || '');
    const attendees = (values.attendees || '')
      .split(',')
      .map(s => s.trim())
      .filter(Boolean);

    let dtStart = '', dtEnd = '';
    if(values.allDay){
      // all day event uses DATE form YYYYMMDD and DTEND should be next day
      const start = values.startDate?.replaceAll('-','');
      const dtEndDate = nextDay(values.endDate || values.startDate);
      const end = dtEndDate.getFullYear().toString() + pad(dtEndDate.getMonth()+1) + pad(dtEndDate.getDate());
      dtStart = `DTSTART;VALUE=DATE:${start}`;
      dtEnd = `DTEND;VALUE=DATE:${end}`;
    }else{
      const start = parseLocalDateTime(values.startDate, values.startTime);
      const end = parseLocalDateTime(values.endDate, values.endTime);
      if(start) dtStart = `DTSTART:${toUTCString(start)}`;
      if(end) dtEnd = `DTEND:${toUTCString(end)}`;
    }

    const lines = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//QuickInvite by SWC//EN',
      'CALSCALE:GREGORIAN',
      'METHOD:PUBLISH',
      'BEGIN:VEVENT',
      `UID:${uid}`,
      `DTSTAMP:${stamp}`,
      dtStart,
      dtEnd,
      `SUMMARY:${title}`,
      location ? `LOCATION:${location}` : '',
      description ? foldLongLine(`DESCRIPTION:${description}`) : '',
      ...attendees.map(a => `ATTENDEE;CN=${a};ROLE=REQ-PARTICIPANT:MAILTO:${a}`),
      'END:VEVENT',
      'END:VCALENDAR'
    ].filter(Boolean);

    return lines.join('\r\n') + '\r\n';
  }

  function esc(s){
    // Escape comma, semicolon, backslash, and newlines for ICS
    return String(s)
      .replace(/\\/g,'\\\\')
      .replace(/\n/g,'\\n')
      .replace(/,/g,'\\,')
      .replace(/;/g,'\\;');
  }

  function foldLongLine(line){
    // iCal recommends lines no longer than 75 octets, fold with CRLF + space
    const chunk = 70;
    if(line.length <= chunk) return line;
    let out = '';
    for(let i=0; i<line.length; i+=chunk){
      out += (i === 0 ? '' : '\r\n ') + line.slice(i, i+chunk);
    }
    return out;
  }

  function cryptoRandom(){
    if(window.crypto && crypto.getRandomValues){
      const buf = new Uint8Array(16);
      crypto.getRandomValues(buf);
      return [...buf].map(x => x.toString(16).padStart(2,'0')).join('');
    }
    // Fallback
    return Math.random().toString(16).slice(2) + Date.now().toString(16);
  }

  function valuesFromUI(){
    return {
      title: els.title.value.trim(),
      startDate: els.startDate.value,
      startTime: els.startTime.value,
      endDate: els.endDate.value || els.startDate.value,
      endTime: els.endTime.value,
      allDay: els.allDay.checked,
      location: els.location.value.trim(),
      description: els.description.value.trim(),
      attendees: els.attendees.value.trim()
    };
  }

  function validate(values){
    const errors = [];
    if(!values.title) errors.push('Title is required');
    if(!values.startDate) errors.push('Start date is required');
    if(!values.allDay){
      if(!values.startTime) errors.push('Start time is required');
      if(!values.endTime) errors.push('End time is recommended');
    }
    // Basic chronological check when both start and end present
    if(!values.allDay && values.startDate && values.startTime && values.endDate && values.endTime){
      const s = parseLocalDateTime(values.startDate, values.startTime);
      const e = parseLocalDateTime(values.endDate, values.endTime);
      if(e < s){ errors.push('End must be after start'); }
    }
    return errors;
  }

  function updatePreview(){
    const vals = valuesFromUI();
    const errs = validate(vals);
    if(errs.length){
      els.icsPreview.textContent = 'Fix the following issues:\n - ' + errs.join('\n - ');
      return;
    }
    const ics = buildICSText(vals);
    els.icsPreview.textContent = ics;
  }

  function downloadICS(text, filename='event.ics'){
    const blob = new Blob([text], {type: 'text/calendar;charset=utf-8'});
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  function gcalLink(values){
    // Build Google Calendar template link
    // Dates format: YYYYMMDD or YYYYMMDDTHHMMSSZ
    let dates = '';
    if(values.allDay){
      const start = values.startDate.replaceAll('-','');
      // Google expects end exclusive for all day as well
      const nd = nextDay(values.endDate || values.startDate);
      const end = nd.getFullYear().toString() + pad(nd.getMonth()+1) + pad(nd.getDate());
      dates = `${start}/${end}`;
    }else{
      const s = parseLocalDateTime(values.startDate, values.startTime);
      const e = parseLocalDateTime(values.endDate || values.startDate, values.endTime || values.startTime);
      dates = `${toUTCString(s)}/${toUTCString(e)}`;
    }
    const params = new URLSearchParams({
      action: 'TEMPLATE',
      text: values.title,
      details: values.description || '',
      location: values.location || '',
      dates
    });
    return `https://www.google.com/calendar/render?${params.toString()}`;
  }

  function toast(msg){
    // Simple inline toast using aria-live for accessibility
    let t = document.getElementById('toast');
    if(!t){
      t = document.createElement('div');
      t.id = 'toast';
      t.setAttribute('role','status');
      t.setAttribute('aria-live','polite');
      Object.assign(t.style, {
        position:'fixed', left:'50%', bottom:'20px', transform:'translateX(-50%)',
        background:'rgba(0,0,0,0.6)', color:'#fff', padding:'10px 14px', borderRadius:'999px',
        border:'1px solid rgba(255,255,255,0.2)', boxShadow:'0 8px 30px rgba(0,0,0,0.4)',
        zIndex:'9999', backdropFilter:'blur(6px)'
      });
      document.body.appendChild(t);
    }
    t.textContent = msg;
    t.style.opacity = '1';
    setTimeout(()=> t.style.opacity='0', 1800);
  }

  // Templates in localStorage
  const LS_KEY = 'quickinvite_templates_v1';
  function saveTemplate(values){
    const name = prompt('Template name');
    if(!name) return;
    const all = loadTemplates();
    all.push({ name, values });
    localStorage.setItem(LS_KEY, JSON.stringify(all));
    renderTemplates();
    toast('Template saved');
  }
  function loadTemplates(){
    try{ return JSON.parse(localStorage.getItem(LS_KEY)) || []; }
    catch{ return []; }
  }
  function renderTemplates(){
    const list = loadTemplates();
    els.templateList.innerHTML = '';
    if(!list.length){
      els.templateList.innerHTML = '<span class="hint">No templates yet</span>';
      return;
    }
    list.forEach((t, idx)=>{
      const chip = document.createElement('button');
      chip.className = 'template-chip';
      chip.textContent = t.name;
      chip.addEventListener('click', ()=>{
        applyValues(t.values);
        updatePreview();
      });
      // Right click to delete
      chip.addEventListener('contextmenu', (e)=>{
        e.preventDefault();
        if(confirm('Delete template?')){
          const all = loadTemplates();
          all.splice(idx,1);
          localStorage.setItem(LS_KEY, JSON.stringify(all));
          renderTemplates();
        }
      });
      els.templateList.appendChild(chip);
    });
  }

  function applyValues(v){
    els.title.value = v.title || '';
    els.startDate.value = v.startDate || '';
    els.startTime.value = v.startTime || '';
    els.endDate.value = v.endDate || v.startDate || '';
    els.endTime.value = v.endTime || '';
    els.allDay.checked = !!v.allDay;
    els.location.value = v.location || '';
    els.description.value = v.description || '';
    els.attendees.value = v.attendees || '';
  }

  function initDefaults(){
    // Default to today with a thirty minute slot ahead
    const now = new Date();
    const in30 = new Date(now.getTime() + 30*60*1000);
    const today = `${now.getFullYear()}-${pad(now.getMonth()+1)}-${pad(now.getDate())}`;
    const todayEnd = `${in30.getFullYear()}-${pad(in30.getMonth()+1)}-${pad(in30.getDate())}`;
    const hhmm = `${pad(now.getHours())}:${pad(now.getMinutes())}`;
    const hhmmEnd = `${pad(in30.getHours())}:${pad(in30.getMinutes())}`;
    els.startDate.value = today;
    els.endDate.value = todayEnd;
    els.startTime.value = hhmm;
    els.endTime.value = hhmmEnd;
    els.tz.textContent = state.tz;
  }

  // Listeners
  ['input','change'].forEach(evt => {
    document.addEventListener(evt, (e)=>{
      if(e.target.closest('input, textarea, select')) updatePreview();
    });
  });

  els.btnGenerate.addEventListener('click', ()=>{
    const vals = valuesFromUI();
    const errs = validate(vals);
    if(errs.length){ toast(errs[0]); return; }
    const ics = buildICSText(vals);
    const safeTitle = vals.title.trim().replace(/[^a-z0-9]+/gi,'_').slice(0,50) || 'event';
    downloadICS(ics, `${safeTitle}.ics`);
  });

  els.btnCopy.addEventListener('click', async ()=>{
    const vals = valuesFromUI();
    const errs = validate(vals);
    if(errs.length){ toast(errs[0]); return; }
    const ics = buildICSText(vals);
    try{
      await navigator.clipboard.writeText(ics);
      toast('ICS copied');
    }catch{
      toast('Copy failed');
    }
  });

  els.btnGCal.addEventListener('click', ()=>{
    const vals = valuesFromUI();
    const errs = validate(vals);
    if(errs.length){ toast(errs[0]); return; }
    const url = gcalLink(vals);
    window.open(url, '_blank');
  });

  els.btnSave.addEventListener('click', ()=>{
    saveTemplate(valuesFromUI());
  });

  // Ready
  initDefaults();
  renderTemplates();
  updatePreview();
})();
// Set 30 min
;(() => {
  const field = id => document.getElementById(id);
  const control = field('toolExtra');
  control.addEventListener('click', () => {
    if (field('allDay').checked) field('allDay').click();
    const end = new Date(field('startDate').value + 'T' + field('startTime').value);
    if (!Number.isFinite(+end)) return field('startDate').focus();
    end.setTime(end.getTime() + 1800000);
    const stamp = new Date(+end - end.getTimezoneOffset() * 60000).toISOString();
    field('endDate').value = stamp.slice(0,10);
    field('endTime').value = stamp.slice(11,16);
    field('endTime').dispatchEvent(new Event('input', {bubbles:true}));
  });
})();

function parseIPv4(str) {
  const m = String(str).trim().match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const parts = m.slice(1, 5).map(Number);
  if (parts.some(p => p < 0 || p > 255)) return null;
  return parts;
}
function octetsToInt(o) {
  return ((o[0] << 24) | (o[1] << 16) | (o[2] << 8) | o[3]) >>> 0;
}


function intToDotted(n) {
  return [24, 16, 8, 0].map(shift => (n >>> shift) & 255).join('.');
}


function cidrToMaskInt(cidr) {
  return cidr === 0 ? 0 : (0xFFFFFFFF << (32 - cidr)) >>> 0;
}


function maskToCidr(str) {
  const o = parseIPv4(str);
  if (!o) return null;
  const n = octetsToInt(o);

  const inv = (~n) >>> 0;
  if ((inv & (inv + 1)) !== 0) return null;
  return 32 - Math.round(Math.log2(inv + 1 === 0 ? 1 : inv + 1)) === 32 && n === 0
    ? 0
    : (n === 0xFFFFFFFF ? 32 : 32 - Math.log2(inv + 1));
}


function ipClass(firstOctet) {
  if (firstOctet >= 0 && firstOctet <= 127) return firstOctet === 127 ? 'A (loopback range)' : 'A';
  if (firstOctet >= 128 && firstOctet <= 191) return 'B';
  if (firstOctet >= 192 && firstOctet <= 223) return 'C';
  if (firstOctet >= 224 && firstOctet <= 239) return 'D (multicast)';
  return 'E (reserved)';
}


function smallestCidrForHosts(hostsNeeded) {
  if (!Number.isInteger(hostsNeeded) || hostsNeeded < 1) return null;
  if (hostsNeeded > (Math.pow(2, 32) - 2)) return null; // bigger than all of IPv4
  if (hostsNeeded <= 2) {
  
    return 30;
  }
  for (let p = 29; p >= 0; p--) {
    const usable = Math.pow(2, 32 - p) - 2;
    if (usable >= hostsNeeded) return p;
  }
  return 0; 
}



function planVlsm(baseNetworkInt, baseCidr, requirements) {
  const baseSize = Math.pow(2, 32 - baseCidr);
  const baseEnd = baseNetworkInt + baseSize; // one past the last address in the base block

  const withCidr = requirements.map(r => ({ ...r, cidr: smallestCidrForHosts(r.hosts) }));
  const impossible = withCidr.find(r => r.cidr === null);
  if (impossible) return { error: `"${impossible.name}" needs ${impossible.hosts} hosts — too many to fit any block.` };


  const order = withCidr.map((r, i) => i).sort((a, b) => withCidr[a].cidr - withCidr[b].cidr);

  let cursor = baseNetworkInt;
  const allocated = new Array(withCidr.length);
  for (const idx of order) {
    const r = withCidr[idx];
    const size = Math.pow(2, 32 - r.cidr);
    cursor = Math.ceil(cursor / size) * size; 
    if (cursor + size > baseEnd) {
      return { error: `Ran out of room in /${baseCidr} — "${r.name}" doesn't fit after the earlier subnets. Choose a larger base block.` };
    }
    allocated[idx] = { ...r, networkInt: cursor, size };
    cursor += size;
  }
  return { subnets: allocated };
}

/* UI wiring  */

const ipInput = document.getElementById('ipInput');
const cidrSelect = document.getElementById('cidrSelect');
const maskInput = document.getElementById('maskInput');
const ipError = document.getElementById('ipError');
const maskError = document.getElementById('maskError');
const bitGrid = document.getElementById('bitGrid');
const resultsWrap = document.getElementById('resultsWrap');
const placeholderMsg = document.getElementById('placeholderMsg');
const modeMaskBtn = document.getElementById('modeMaskBtn');
const modeHostsBtn = document.getElementById('modeHostsBtn');
const modeVlsmBtn = document.getElementById('modeVlsmBtn');
const maskModeWrap = document.getElementById('maskModeWrap');
const hostsModeWrap = document.getElementById('hostsModeWrap');
const vlsmModeWrap = document.getElementById('vlsmModeWrap');
const hostsInput = document.getElementById('hostsInput');
const hostsError = document.getElementById('hostsError');
const computedCidrEl = document.getElementById('computedCidr');
const vlsmReqInput = document.getElementById('vlsmReqInput');
const vlsmCidrSelect = document.getElementById('vlsmCidrSelect');
const vlsmError = document.getElementById('vlsmError');
const bitCard = document.getElementById('bitCard');
const vlsmResultsWrap = document.getElementById('vlsmResultsWrap');

let mode = 'mask'; // 'mask' | 'hosts' | 'vlsm'


const singleCharts = document.getElementById('singleCharts');
const vlsmChartCard = document.getElementById('vlsmChartCard');
let bitsPieChart = null;
let addressPieChart = null;
let vlsmPieChart = null;

function makeOrUpdatePieChart(existingChart, canvasId, labels, values, title) {
  if (typeof Chart === 'undefined') return existingChart;
  const canvas = document.getElementById(canvasId);
  if (!canvas) return existingChart;
  if (existingChart) {
    existingChart.data.labels = labels;
    existingChart.data.datasets[0].data = values;
    existingChart.options.plugins.title.text = title;
    existingChart.update();
    return existingChart;
  }
  return new Chart(canvas, {
    type: 'pie',
    data: {
      labels,
      datasets: [{ data: values, backgroundColor: ['#0d6efd', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4'], borderColor: '#ffffff', borderWidth: 2 }]
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      plugins: {
        legend: { position: 'bottom' },
        title: { display: false, text: title },
        tooltip: { callbacks: { label: (context) => `${context.label}: ${Number(context.raw).toLocaleString()} address${Number(context.raw) === 1 ? '' : 'es'}` } }
      }
    }
  });
}


function setMode(next) {
  mode = next;
  modeMaskBtn.classList.toggle('active', mode === 'mask');
  modeHostsBtn.classList.toggle('active', mode === 'hosts');
  modeVlsmBtn.classList.toggle('active', mode === 'vlsm');
  maskModeWrap.classList.toggle('hidden', mode !== 'mask');
  hostsModeWrap.classList.toggle('hidden', mode !== 'hosts');
  vlsmModeWrap.classList.toggle('hidden', mode !== 'vlsm');
  bitCard.classList.toggle('hidden', mode === 'vlsm');
  singleCharts.classList.toggle('hidden', mode === 'vlsm');
  vlsmChartCard.classList.toggle('hidden', mode !== 'vlsm');
  render();
}
modeMaskBtn.addEventListener('click', () => setMode('mask'));
modeHostsBtn.addEventListener('click', () => setMode('hosts'));
modeVlsmBtn.addEventListener('click', () => setMode('vlsm'));
setMode('mask');

for (let c = 0; c <= 30; c++) {
  const opt = document.createElement('option');
  opt.value = c;
  opt.textContent = '/' + c;
  if (c === 24) opt.selected = true;
  vlsmCidrSelect.appendChild(opt);
}
vlsmCidrSelect.addEventListener('change', render);
vlsmReqInput.addEventListener('input', render);

const vlsmClearBtn = document.getElementById('vlsmClearBtn');
vlsmClearBtn.addEventListener('click', () => {
  vlsmReqInput.value = '';
  vlsmResultsWrap.innerHTML = '';
  vlsmResultsWrap.classList.add('hidden');
  vlsmError.classList.add('hidden');
  vlsmReqInput.focus();
  render();
});

for (let c = 0; c <= 32; c++) {
  const opt = document.createElement('option');
  opt.value = c;
  opt.textContent = '/' + c;
  if (c === 24) opt.selected = true;
  cidrSelect.appendChild(opt);
}
maskInput.value = intToDotted(cidrToMaskInt(24));

let syncing = false; 

cidrSelect.addEventListener('change', () => {
  syncing = true;
  maskInput.value = intToDotted(cidrToMaskInt(Number(cidrSelect.value)));
  syncing = false;
  render();
});

maskInput.addEventListener('input', () => {
  if (syncing) return;
  const cidr = maskToCidr(maskInput.value);
  if (cidr !== null) {
    maskInput.classList.remove('invalid');
    maskError.classList.add('hidden');
    cidrSelect.value = cidr;
  } else {
    maskInput.classList.add('invalid');
    maskError.classList.remove('hidden');
  }
  render();
});

ipInput.addEventListener('input', render);
hostsInput.addEventListener('input', render);

function copyToClipboard(text, el) {
  navigator.clipboard?.writeText(text).catch(() => {});
  const original = el.textContent;
  el.textContent = 'Copied';
  setTimeout(() => { el.textContent = original; }, 900);
}

function resultRow(label, value) {
  const row = document.createElement('div');
  row.className = 'result-row';
  row.innerHTML = `
    <div>
      <div class="text-xs" style="color:var(--muted)">${label}</div>
      <div class="mono text-sm mt-0.5">${value}</div>
    </div>
    <span class="copy-btn text-xs">Copy</span>`;
  row.querySelector('.copy-btn').addEventListener('click', (e) => copyToClipboard(value, e.target));
  return row;
}

function render() {
  const ipOctets = parseIPv4(ipInput.value);
  const ipValid = !!ipOctets;
  ipInput.classList.toggle('invalid', !ipValid);
  ipError.classList.toggle('hidden', ipValid);

  if (mode === 'vlsm') {
    resultsWrap.classList.add('hidden');
    renderVlsm(ipOctets, ipValid);
    return;
  }
  vlsmResultsWrap.classList.add('hidden');

  bitGrid.innerHTML = '';
  resultsWrap.innerHTML = '';

  let cidr = null;

  if (mode === 'mask') {
    const maskValid = maskToCidr(maskInput.value) !== null;
    if (maskValid) cidr = Number(cidrSelect.value);
  } else {
   
    const raw = hostsInput.value.trim();
    const hostsNeeded = raw === '' ? NaN : Number(raw);
    const result = smallestCidrForHosts(hostsNeeded);
    if (raw === '') {
      hostsError.classList.add('hidden');
      computedCidrEl.textContent = '—';
    } else if (result === null) {
      hostsError.textContent = hostsNeeded > 0
        ? 'That many hosts do not fit in any IPv4 block.'
        : 'Enter a whole number of 1 or more.';
      hostsError.classList.remove('hidden');
      computedCidrEl.textContent = '—';
    } else {
      hostsError.classList.add('hidden');
      cidr = result;
      computedCidrEl.textContent = '/' + cidr + '  (' + intToDotted(cidrToMaskInt(cidr)) + ')';
    }
  }

  if (!ipValid || cidr === null) {
    placeholderMsg.classList.remove('hidden');
    resultsWrap.classList.add('hidden');
    return;
  }
  placeholderMsg.classList.add('hidden');
  resultsWrap.classList.remove('hidden');

  const ipInt = octetsToInt(ipOctets);
  const maskInt = cidrToMaskInt(cidr);
  const wildcardInt = (~maskInt) >>> 0;
  const networkInt = (ipInt & maskInt) >>> 0;
  const broadcastInt = (networkInt | wildcardInt) >>> 0;

  const totalHosts = Math.pow(2, 32 - cidr);
  let usableHosts, firstHost, lastHost;
  if (cidr >= 31) {
    usableHosts = cidr === 32 ? 1 : 2;
    firstHost = networkInt;
    lastHost = broadcastInt;
  } else {
    usableHosts = totalHosts - 2;
    firstHost = (networkInt + 1) >>> 0;
    lastHost = (broadcastInt - 1) >>> 0;
  }


  bitsPieChart = makeOrUpdatePieChart(bitsPieChart, 'bitsPieChart', ['Network bits', 'Host bits'], [cidr, 32 - cidr], 'Network Bits vs Host Bits');
  addressPieChart = makeOrUpdatePieChart(addressPieChart, 'addressPieChart', ['Usable addresses', 'Reserved / non-usable'], [usableHosts, Math.max(0, totalHosts - usableHosts)], 'Usable vs Reserved Addresses');


  for (let i = 0; i < 32; i++) {
    const bit = (ipInt >>> (31 - i)) & 1;
    const span = document.createElement('span');
    span.className = 'bit ' + (i < cidr ? 'net' : 'host');
    span.textContent = bit;
    bitGrid.appendChild(span);
    if (i % 8 === 7 && i !== 31) {
      const sep = document.createElement('span');
      sep.className = 'w-2';
      bitGrid.appendChild(sep);
    }
  }



  const rows = [
    ['Network address', intToDotted(networkInt)],
    ['Broadcast address', intToDotted(broadcastInt)],
    ['First usable host', intToDotted(firstHost)],
    ['Last usable host', intToDotted(lastHost)],
    ['Total addresses', totalHosts.toLocaleString()],
    ['Usable hosts', usableHosts.toLocaleString()],
    ['CIDR notation', '/' + cidr],
    ['Subnet mask', intToDotted(maskInt)],
    ['Wildcard mask', intToDotted(wildcardInt)],
    ['IP class', ipClass(ipOctets[0])],
  ];
  rows.forEach(([label, value]) => resultsWrap.appendChild(resultRow(label, value)));
}


function parseVlsmRequirements(text) {
  return text.split(/[\n,]+/).map(s => s.trim()).filter(Boolean).map((line, i) => {
    const m = line.match(/^(.*?):\s*(\d+)\s*$/);
    if (m) return { name: m[1].trim() || `Subnet ${i + 1}`, hosts: Number(m[2]) };
    const n = Number(line);
    return { name: `Subnet ${i + 1}`, hosts: Number.isFinite(n) ? n : NaN };
  });
}

function renderVlsm(ipOctets, ipValid) {
  vlsmChartCard.classList.add('hidden');
  vlsmError.classList.add('hidden');
  vlsmResultsWrap.innerHTML = '';

  const baseCidr = Number(vlsmCidrSelect.value);
  const reqText = vlsmReqInput.value.trim();

  if (!ipValid || reqText === '') {
    placeholderMsg.classList.remove('hidden');
    vlsmResultsWrap.classList.add('hidden');
    return;
  }

  const requirements = parseVlsmRequirements(reqText);
  const badLine = requirements.find(r => !Number.isInteger(r.hosts) || r.hosts < 1);
  if (badLine) {
    vlsmError.textContent = 'Each line needs a whole number of hosts, e.g. "Sales:50" or just "50".';
    vlsmError.classList.remove('hidden');
    placeholderMsg.classList.add('hidden');
    vlsmResultsWrap.classList.add('hidden');
    return;
  }

  const baseNetworkInt = (octetsToInt(ipOctets) & cidrToMaskInt(baseCidr)) >>> 0;
  const plan = planVlsm(baseNetworkInt, baseCidr, requirements);

  if (plan.error) {
    vlsmError.textContent = plan.error;
    vlsmError.classList.remove('hidden');
    placeholderMsg.classList.add('hidden');
    vlsmResultsWrap.classList.add('hidden');
    return;
  }

  placeholderMsg.classList.add('hidden');
  vlsmResultsWrap.classList.remove('hidden');
  vlsmChartCard.classList.remove('hidden');


  const allocatedAddresses = plan.subnets.reduce((sum, subnet) => sum + subnet.size, 0);
  const baseAddresses = Math.pow(2, 32 - baseCidr);
  const unusedAddresses = Math.max(0, baseAddresses - allocatedAddresses);
  const vlsmLabels = plan.subnets.map((subnet) => `${subnet.name} (/${subnet.cidr})`);
  const vlsmValues = plan.subnets.map((subnet) => subnet.size);
  if (unusedAddresses > 0) {
    vlsmLabels.push('Unused base-block space');
    vlsmValues.push(unusedAddresses);
  }
  vlsmPieChart = makeOrUpdatePieChart(vlsmPieChart, 'vlsmPieChart', vlsmLabels, vlsmValues, 'VLSM Subnet Allocation');


  const displayOrder = [...plan.subnets].sort((a, b) => b.hosts - a.hosts);

  displayOrder.forEach(s => {
    const broadcastInt = s.networkInt + s.size - 1;
    const usable = s.cidr >= 31 ? (s.cidr === 32 ? 1 : 2) : s.size - 2;
    const first = s.cidr >= 31 ? s.networkInt : s.networkInt + 1;
    const last = s.cidr >= 31 ? broadcastInt : broadcastInt - 1;

    const card = document.createElement('div');
    card.className = 'card overflow-hidden';
    card.innerHTML = `
      <div class="flex items-center justify-between px-4 py-3" style="border-bottom:1px solid var(--border)">
        <span class="text-sm font-medium">${s.name}</span>
        <span class="mono text-xs" style="color:var(--muted)">needs ${s.hosts} · gets ${usable} usable</span>
      </div>`;
    const rows = [
      ['CIDR block', intToDotted(s.networkInt) + '/' + s.cidr],
      ['Network address', intToDotted(s.networkInt)],
      ['Broadcast address', intToDotted(broadcastInt)],
      ['Usable range', intToDotted(first) + ' – ' + intToDotted(last)],
      ['Subnet mask', intToDotted(cidrToMaskInt(s.cidr))],
    ];
    rows.forEach(([label, value]) => card.appendChild(resultRow(label, value)));
    vlsmResultsWrap.appendChild(card);
  });
}

render();

# Subnetting Calculator

A browser-based **IPv4 subnetting calculator** built with plain HTML, CSS and JavaScript. Enter an IP address and a mask (or the number of hosts you need) and instantly get the complete subnet breakdown, a 32-bit visual, and charts. It also includes a **VLSM planner** that splits one network into several differently sized subnets.

There is no backend, no installation and no build step. Everything runs inside the browser.

---

## Who can use it

- **Networking students** learning subnetting, CIDR, wildcard masks and VLSM, and wanting to verify their manual answers.
- **Teachers and trainers** who want to demonstrate how network and host bits split an address.
- **Network and IT beginners** planning a small office, lab or home network.
- **Exam candidates** (CCNA / N+ / college networking) practising subnet problems.

## How to use it

Open `index.html` in any modern browser (an internet connection is needed for the Tailwind, Chart.js and Google Fonts CDNs).

1. Enter an **IPv4 address** (default `192.168.1.1`).
2. Pick one of the three modes using the tabs.

### Mode 1: By subnet mask
- Type a subnet mask (e.g. `255.255.255.0`) **or** choose a CIDR prefix (`/0` to `/32`) from the dropdown.
- Both fields stay in sync: changing one updates the other.
- Shows the full subnet details, bit visual and two pie charts.

### Mode 2: By required hosts
- Enter how many hosts the network needs (e.g. `50`).
- The calculator finds the **smallest subnet** that can hold them and shows its mask (e.g. `/26 (255.255.255.192)`).
- Shows the same full details, bit visual and charts.

### Mode 3: VLSM
- Enter one requirement per line as `Name:Hosts`, or just a number:

  ```text
  Sales:50
  IT:20
  Guest:10
  Servers:5
  ```
- Choose the **base block** (default `/24`) that the subnets will be carved out of.
- Get one result card per subnet, plus a pie chart of the allocation. Use **Clear** to reset the list.

---

## Features

| Feature | Description |
|---|---|
| Subnet details | Network address, broadcast address, first usable host, last usable host |
| Address counts | Total addresses and usable hosts |
| Mask formats | CIDR notation, dotted subnet mask, wildcard mask |
| IP class | Class A, B, C, D (multicast), E (reserved) and loopback note |
| 32-bit visual | Binary address in 4 octets, network bits (blue) and host bits (green) |
| Pie charts | Network vs host bits, usable vs reserved addresses, VLSM allocation |
| VLSM planner | Largest-first allocation, aligned blocks, no overlaps, shows unused space |
| Copy buttons | One-click copy for every result value |
| Live results | Everything updates as you type |
| Validation | Clear messages for invalid IP, invalid mask, bad host count, and VLSM overflow |
| Special cases | `/31` point-to-point (RFC 3021) and `/32` single-host routes |
| Responsive design | Works on desktop and mobile |

---

## Functions in the code (`script.js`)

### Calculation functions
| Function | What it does |
|---|---|
| `parseIPv4(str)` | Checks that the text is a valid IPv4 address and returns its 4 octets, or `null` if invalid |
| `octetsToInt(o)` | Converts 4 octets into one unsigned 32-bit number |
| `intToDotted(n)` | Converts a 32-bit number back to dotted format (`192.168.1.0`) |
| `cidrToMaskInt(cidr)` | Builds the 32-bit mask for a prefix length (`/24` becomes `255.255.255.0`) |
| `maskToCidr(str)` | Converts a dotted mask to CIDR and rejects non-contiguous masks (e.g. `255.0.255.0`) |
| `ipClass(firstOctet)` | Returns the IP class (A to E) from the first octet |
| `smallestCidrForHosts(n)` | Finds the smallest prefix that gives at least `n` usable hosts |
| `planVlsm(base, cidr, reqs)` | Allocates the VLSM subnets largest-first inside the base block and returns an error if they do not fit |
| `parseVlsmRequirements(text)` | Reads the `Name:Hosts` lines from the VLSM text box |

### Display and UI functions
| Function | What it does |
|---|---|
| `render()` | Main function. Reads the inputs, calculates everything and updates the page |
| `renderVlsm(ipOctets, ipValid)` | Builds the VLSM result cards and chart |
| `setMode(next)` | Switches between mask, hosts and VLSM modes and shows or hides the right sections |
| `resultRow(label, value)` | Creates one result row with its Copy button |
| `copyToClipboard(text, el)` | Copies a value and briefly shows "Copied" |
| `makeOrUpdatePieChart(...)` | Creates or updates a Chart.js pie chart |

---

## How the calculation works

```text
network   = IP AND mask
wildcard  = NOT mask
broadcast = network OR wildcard
total     = 2^(32 - prefix)
usable    = total - 2        (/31 gives 2, /32 gives 1)
first     = network + 1
last      = broadcast - 1
```

**Example:** `192.168.1.10/26`

| Item | Value |
|---|---|
| Network | 192.168.1.0 |
| Broadcast | 192.168.1.63 |
| Usable range | 192.168.1.1 to 192.168.1.62 |
| Usable hosts | 62 |
| Subnet mask | 255.255.255.192 |
| Wildcard | 0.0.0.63 |

**VLSM logic:** requirements are sorted largest first. Each one gets the smallest block that fits, placed on its natural boundary (a block of size 2^k starts at a multiple of 2^k). This avoids gaps and overlaps.

---

## Project structure

```text
.
├── index.html     # Page layout
├── style.css      # Styling and responsive design
├── script.js      # All calculation logic, VLSM planner, UI and charts
├── images/        # College logo and profile photo
├── LICENSE
└── README.md
```

## Built with

HTML5, CSS3, JavaScript (ES6), [Tailwind CSS](https://tailwindcss.com/) (CDN), [Chart.js](https://www.chartjs.org/), IBM Plex Sans and IBM Plex Mono fonts.

## License

MIT License. See[MIT License](LICENSE).

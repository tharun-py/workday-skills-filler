# ⚡ Workday Skills Filler

A Chrome extension that automates filling in skills on Workday job applications. Save time by bulk-adding your skills with a single click.

![Extension Preview](docs/preview.png)

## ✨ Features

- **Bulk Skill Entry** - Add multiple skills at once (comma or newline separated)
- **Smart Detection** - Automatically finds and selects matching skills from Workday dropdowns
- **Duplicate Prevention** - Tracks selected skills to avoid accidentally unchecking them
- **Configurable Speed** - Adjust delay between skills to match your connection speed
- **Stop Anytime** - Interrupt the process whenever you need
- **Works Everywhere** - Compatible with all Workday job application portals

## 🚀 Installation

### From Chrome Web Store (Recommended)
*Coming soon*

### Manual Installation (Developer Mode)
1. Download or clone this repository
2. Open Chrome and go to `chrome://extensions/`
3. Enable **Developer mode** (toggle in top right)
4. Click **Load unpacked**
5. Select the `workday-skills-filler` folder

## 📖 How to Use

1. Navigate to any Workday job application with a skills section
2. Click the extension icon in your browser toolbar
3. Enter your skills (one per line or comma-separated):
   ```
   Python, JavaScript, React, SQL, AWS
   ```
4. Click **Start Filling**
5. Watch as your skills are automatically added!

## ⚙️ Configuration

| Setting | Description | Default |
|---------|-------------|---------|
| Delay between skills | Time to wait between each skill entry (ms) | 800 |

## 🛠️ Tech Stack

- **Manifest V3** - Latest Chrome extension standard
- **Vanilla JavaScript** - No frameworks, fast and lightweight
- **Chrome APIs** - Storage, Scripting, Tabs

## 🤝 Contributing

Contributions are welcome! Feel free to:
- Report bugs
- Suggest features
- Submit pull requests

## 📝 License

MIT License - feel free to use this for personal or commercial purposes.

## ⚠️ Disclaimer

This extension is provided as-is. While it's designed to work with Workday's job application system, Workday's UI may vary between organizations. The extension does not store or transmit any personal data - all processing happens locally in your browser.

---

**Made with ❤️ to save job seekers time**

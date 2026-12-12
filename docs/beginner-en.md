# ext-gauge for beginners (English)

This guide is for people who have never used a terminal or GitHub. You only need a web browser. It takes about 5 minutes.

**What ext-gauge does:** it looks at the *extensions* (add-ons) installed in your code editor or web browser and tells you, in plain words, what each one is allowed to do. If you save a *snapshot* (a small file that records what was installed), next time it also shows what changed. It never sends anything anywhere.

## Step 1: Download

1. Open the ext-gauge page on GitHub (a website where people share programs).
2. Click the green **Code** button, then **Download ZIP**.

## Step 2: Unzip

- **Windows:** right-click the downloaded file → **Extract All** → **Extract**.
- **Mac:** double-click the downloaded file.

You now have a folder called `ext-gauge-main` (or similar).

## Step 3: Open ext-gauge.html

Double-click `ext-gauge.html` inside that folder. It opens in your browser like a web page, but it is a file on your computer.

## Try the sample first

Click **▶ Try sample**. You see a made-up result with every kind of group:

- **Known malicious**: matches a published attack. In real life you would follow the steps shown right away.
- **Notable change since snapshot**: something changed in a way worth a look.
- **Broad permissions (for your information)**: can do a lot, which is normal for tools like ad blockers. Not a warning.
- **Normal**: nothing to report.

Click **日本語** at the top right to switch the language.

## Check your own computer

1. Under **1. Find the folder**, check that your system (Windows, macOS or Linux) is selected.
2. Find the line for your app (for example **Chrome** or **VS Code**) and click **Copy**. This copies the folder's address.
3. Click **Choose a folder** on the same line. A folder window opens.
4. Paste the address:
   - **Windows:** click the address bar at the top of the window, paste (Ctrl+V) and press Enter.
   - **Mac:** press ⌘⇧G (Command + Shift + G), paste (⌘V) and press Enter.
   - **Linux:** press Ctrl+L, paste and press Enter.
5. For Chrome, Edge and Brave, replace `<Profile>` with **Default** (or **Profile 1**, **Profile 2** if you use several profiles).
6. Choose the folder. Your browser may ask whether to "upload" files: that only lets the page read them. Nothing is sent anywhere.

For **Firefox**, choose the file `extensions.json` inside your profile folder with **Choose a file**.

**If you picked the wrong folder** (for example the whole browser profile, which also holds your passwords and cookies), ext-gauge says so and reads nothing. Choose the `Extensions` folder inside it instead.

At the bottom of the result, **What was opened** lists exactly which kinds of files were read and how many.

## Next time: see what changed

1. After a check, click **Save snapshot**. A small `.json` file is saved in your Downloads folder.
2. Some weeks later, check the same folder again and click **Compare with a saved snapshot**, then choose that file.

Changes worth a look move into **Notable change since snapshot**.

## Words used

- **Extension / add-on / plugin:** a small program you add to an app to give it new features.
- **Manifest:** the settings file of an extension, which says what it is allowed to do.
- **Snapshot:** a record of what was installed at one moment, so two moments can be compared.
- **Fingerprint (hash):** a short code calculated from a file. If one byte changes, the code changes. Used by the optional **Deep check**.
- **Terminal:** a text window where you type commands. You do not need it for the web page.

## Important

Please read the **Disclaimer** at the end of [README.md](../README.md#disclaimer) (it is also at the bottom of `ext-gauge.html`).

# Notes

This is a clean, minimalistic notes app. The interface is designed to be simple and distraction-free.

It uses Supabase in the background to safely handle user accounts and sync everything to a database in real time. There is also a guest mode that just saves your notes locally in your browser using local storage.

live version here:
https://ankita-notes.vercel.app/

source code here:
https://github.com/tryankita/notes

If you want to grab the code and run it yourself on your own machine
Clone the code from GitHub and move into the project folder by running this in your terminal:

```bash
git clone https://github.com/tryankita/notes.git
cd notes
```

Since this is a straightforward static site, it doesn't need a complex build step or package installation. You just need to run a basic local web server. If you have Python installed, you can spin one up instantly:

```bash
python -m http.server 8000
```

Then just open your browser and head to `http://localhost:8000`.

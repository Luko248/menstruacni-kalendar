# Menstruační kalendář Luna

Přehledná webová aplikace pro sledování cyklu, historii menstruace, odhad ovulace a export do kalendáře ve formátu `.ics`.

## Lokální spuštění

```bash
npm ci
npm run dev
```

Aplikace poběží na adrese vypsané terminálem (obvykle [http://localhost:5173](http://localhost:5173)). Historie a nastavení se ukládají pouze do `localStorage` daného prohlížeče.

## Automatické nasazení

Workflow `.github/workflows/deploy.yml` po každém pushi do `main` sestaví čistě statickou aplikaci a publikuje ji přes GitHub Pages. Nepotřebuje žádné externí služby ani secrets.

V repozitáři stačí v **Settings → Pages → Build and deployment → Source** zvolit **GitHub Actions**. První nasazení pak lze spustit v **Actions → Deploy Luna to GitHub Pages → Run workflow**; další proběhnou automaticky z větve `main`.

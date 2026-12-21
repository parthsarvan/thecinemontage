# Deploying theCineMontage on a Single AWS EC2 Instance

This guide gets **theCineMontage** live on a single **Ubuntu 24.04 LTS EC2 instance** (e.g., `t3.small` or `t3.micro` with swap) running Next.js (PM2) + PostgreSQL 16 + Nginx + free HTTPS (Let's Encrypt).

---

## 1. Launch EC2 & Security Group
- **AMI:** Ubuntu Server 24.04 LTS (64-bit)
- **Instance Type:** `t3.small` (2 GB RAM recommended for `next build`; `t3.micro` works with a 2 GB swapfile)
- **Storage:** 20–30 GB gp3
- **Security Group Inbound Rules:**
  - `SSH (22)` — Your IP
  - `HTTP (80)` — `0.0.0.0/0`
  - `HTTPS (443)` — `0.0.0.0/0`
  *(Do NOT open port 3000 or 5432 publicly!)*

---

## 2. Install Node 22, PostgreSQL 16, Nginx, PM2 & Certbot
SSH into your EC2 instance and run:

```bash
sudo apt update && sudo apt upgrade -y
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs postgresql postgresql-contrib nginx certbot python3-certbot-nginx git
sudo npm install -g pm2
```

---

## 3. Create the Production PostgreSQL Database
```bash
sudo -u postgres psql -c "CREATE USER cinemontage WITH PASSWORD 'STRONG_DB_PASSWORD';"
sudo -u postgres psql -c "CREATE DATABASE cinemontage OWNER cinemontage;"
```

*(Tip: You can also export your local `cinemontage` database with `pg_dump` and restore it straight into EC2 so all 85+ titles you already pulled move to prod in 10 seconds!)*

---

## 4. Clone, Configure `.env`, Build & Start
```bash
sudo mkdir -p /var/www/thecinemontage
sudo chown -R $USER:$USER /var/www/thecinemontage
git clone <YOUR_GITHUB_REPO_URL> /var/www/thecinemontage
cd /var/www/thecinemontage
```

Create `/var/www/thecinemontage/.env`:
```env
DATABASE_URL="postgresql://cinemontage:STRONG_DB_PASSWORD@localhost:5432/cinemontage?schema=public"
JWT_SECRET="GENERATE_A_LONG_RANDOM_64_CHAR_SECRET"
TMDB_API_KEY="YOUR_TMDB_API_KEY"
TMDB_READ_ACCESS_TOKEN="YOUR_TMDB_READ_ACCESS_TOKEN"
OMDB_API_KEY="YOUR_OMDB_API_KEY"
```

Build and launch:
```bash
npm ci
npx prisma db push
npx prisma generate
npm run db:seed
npm run build
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

*(Important: Immediately sign in as `founder@thecinemontage.com`, go to `/account`, and change your Founder password!)*

---

## 5. Configure Nginx Reverse Proxy + Free HTTPS
Create `/etc/nginx/sites-available/thecinemontage`:

```nginx
server {
    listen 80;
    server_name thecinemontage.com www.thecinemontage.com;

    client_max_body_size 10M;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Enable Nginx & issue SSL certificate (after pointing your domain DNS `A` record to the EC2 Elastic IP):
```bash
sudo ln -s /etc/nginx/sites-available/thecinemontage /etc/nginx/sites-enabled/
sudo rm -f /etc/nginx/sites-enabled/default
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d thecinemontage.com -d www.thecinemontage.com
```

Verify health:
```bash
curl https://thecinemontage.com/api/health
```

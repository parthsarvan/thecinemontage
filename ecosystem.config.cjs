module.exports = {
  apps: [
    {
      name: "thecinemontage",
      script: "npm",
      args: "run start",
      cwd: "/var/www/thecinemontage",
      env: {
        NODE_ENV: "production",
        PORT: 3000,
      },
      instances: 1,
      autorestart: true,
      max_memory_restart: "700M",
    },
  ],
};

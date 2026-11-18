const { PrismaClient } = require("@prisma/client");

async function main() {
  const prisma = new PrismaClient();
  const adminCategory = await prisma.category.upsert({ where: { id: "category-ayam" }, update: {}, create: { id: "category-ayam", name: "Ayam" } });
  await prisma.category.upsert({ where: { id: "category-minuman" }, update: {}, create: { id: "category-minuman", name: "Minuman" } });
  await prisma.menu.upsert({
    where: { id: "menu-ayam-original" },
    update: {},
    create: { id: "menu-ayam-original", name: "Ayam Penyet Original", description: "Ayam goreng, sambal, lalapan, dan nasi", price: 22000, available: true, categoryId: adminCategory.id },
  });
  await prisma.$disconnect();
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});

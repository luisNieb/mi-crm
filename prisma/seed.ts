import 'dotenv/config'

import { PrismaPg } from '@prisma/adapter-pg'
import { Pool } from 'pg'
import { BusinessType, PrismaClient, WholesaleRuleType } from '@/src/generated/prisma'


const pool = new Pool({ connectionString: process.env.DATABASE_URL })
const adapter = new PrismaPg(pool)
const prisma = new PrismaClient({ adapter })

async function main() {
  const demoUser = await prisma.user.upsert({
    where: { email: 'demo@moroleon.mx' },
    update: {},
    create: {
      email: 'demo@moroleon.mx',
      name: 'Lupita González',
      store: {
        create: {
          slug: 'modas-lupita',
          name: 'Modas Lupita Moroleón',
          businessType: BusinessType.CLOTHING,
          whatsappNumber: '5214451000000',
          primaryColor: '#E11D48',
          address: 'Calle Hidalgo #120, Zona Centro, Moroleón, Gto.',
          shippingInfo: 'Envíos a toda la República por Estafeta y Paquetexpress',
          wholesaleRuleType: WholesaleRuleType.MIN_PIECES,
          wholesaleMinPieces: 6,
          products: {
            create: [
              {
                name: 'Conjunto Deportivo Licra Colombiana',
                description: 'Tela de alta compresión, no transparenta, ideal para gimnasio o uso diario.',
                category: 'Conjuntos',
                retailPrice: 280,
                wholesalePrice: 220,
                originalImage: 'https://placehold.co/600x800/png',
                processedImage: 'https://placehold.co/600x800/png',
                variants: [
                  {
                    color: 'Negro',
                    sizes: [
                      { size: 'S', available: true },
                      { size: 'M', available: true },
                      { size: 'L', available: false },
                    ],
                  },
                  {
                    color: 'Palo de Rosa',
                    sizes: [
                      { size: 'S', available: true },
                      { size: 'M', available: true },
                      { size: 'L', available: true },
                    ],
                  },
                ],
              },
            ],
          },
        },
      },
    },
  })

  console.log('Seed completado:', demoUser.email)
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(async () => {
    await prisma.$disconnect()
    await pool.end()
  })
import * as React from 'react'
import { Body, Button, Column, Container, Head, Heading, Hr, Html, Img, Preview, Row, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'
import { LOGO_URL } from './code-email'

type Item = { name: string; quantity: number; unitPrice: number; image?: string | null }
interface Props {
  reference?: string; customerName?: string; items?: Item[]; itemsTotal?: number
  deliveryLabel?: string; deliveryFee?: number; total?: number; recipientName?: string
  deliveryDate?: string; slot?: string; identity?: string; card?: string | null
  status?: string; orderUrl?: string
}

const fg = (n?: number) => `${new Intl.NumberFormat('fr-FR').format(n ?? 0).replace(/\u202f|\u00a0/g, ' ')} FG`

const OrderConfirmation = ({ reference = '—', customerName, items = [], itemsTotal, deliveryLabel, deliveryFee, total, recipientName, deliveryDate, slot, identity, card, status = 'Paiement confirmé', orderUrl = 'https://guilove.shop/mes-cadeaux' }: Props) => (
  <Html lang="fr" dir="ltr">
    <Head />
    <Preview>Commande {reference} confirmée — GuiLove Gifts</Preview>
    <Body style={main}>
      <Container style={container}>
        <Img src={LOGO_URL} width="72" height="72" alt="GuiLove Gifts" style={{ margin: '0 auto 16px', borderRadius: '18px' }} />
        <Heading style={h1}>Commande confirmée</Heading>
        <Text style={refStyle}>N° {reference}</Text>
        <Text style={text}>{customerName ? `Bonjour ${customerName},` : 'Bonjour,'}</Text>
        <Text style={text}>Votre paiement a bien été confirmé et votre commande GuiLove Gifts est enregistrée. Notre équipe contactera le destinataire afin de confirmer son adresse et son créneau de disponibilité.</Text>

        <Section style={box}>
          <Text style={label}>Articles</Text>
          {items.map((it, i) => (
            <Row key={i} style={{ marginBottom: '6px' }}>
              {it.image ? <Column style={{ width: '56px', verticalAlign: 'top' }}><Img src={it.image} width="48" height="48" alt="" style={{ borderRadius: '10px', objectFit: 'cover' }} /></Column> : null}
              <Column style={cell}>{it.name} × {it.quantity}<br /><span style={muted}>{fg(it.unitPrice)} l’unité</span></Column>
              <Column style={cellRight}>{fg(it.unitPrice * it.quantity)}</Column>
            </Row>
          ))}
          <Hr style={hr} />
          <Row><Column style={cell}>Sous-total</Column><Column style={cellRight}>{fg(itemsTotal)}</Column></Row>
          <Row><Column style={cell}>{deliveryLabel ?? 'Livraison'}</Column><Column style={cellRight}>{fg(deliveryFee)}</Column></Row>
          <Hr style={hr} />
          <Row><Column style={{ ...cell, fontWeight: 'bold' }}>Total payé</Column><Column style={{ ...cellRight, fontWeight: 'bold', color: '#be123c' }}>{fg(total)}</Column></Row>
        </Section>

        <Section style={box}>
          <Text style={label}>Livraison</Text>
          <Text style={line}>Destinataire : <strong>{recipientName ?? '—'}</strong></Text>
          <Text style={line}>Date prévue : <strong>{deliveryDate ?? '—'}</strong></Text>
          <Text style={line}>Créneau : <strong>{slot ?? '—'}</strong></Text>
          <Text style={line}>Identité : <strong>{identity ?? '—'}</strong></Text>
          {card ? <Text style={line}>Carte : « {card} »</Text> : null}
          <Text style={line}>Statut : <strong>{status}</strong></Text>
        </Section>

        <Section style={{ textAlign: 'center', margin: '28px 0' }}>
          <Button href={orderUrl} style={button}>Suivre ma commande</Button>
        </Section>
        <Text style={text}>Merci de faire confiance à GuiLove Gifts pour transmettre votre émotion.</Text>
        <Text style={small}>GuiLove Gifts ne vous demandera jamais votre code PIN, mot de passe ou code secret Mobile Money.</Text>
        <Hr style={{ borderColor: '#f3d6dd', margin: '24px 0 12px' }} />
        <Text style={slogan}>Offrez plus qu’un cadeau, offrez une émotion.</Text>
        <Text style={site}>GuiLove.shop</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: OrderConfirmation,
  subject: (d: Record<string, any>) => `Commande ${d['reference'] ?? ''} confirmée — GuiLove Gifts`,
  displayName: 'Confirmation de commande',
  previewData: {
    reference: 'GLG-261005-04C5E2', customerName: 'Mamadou Diallo',
    items: [{ name: 'Bouquet de roses', quantity: 1, unitPrice: 250000 }, { name: 'Chocolats', quantity: 2, unitPrice: 75000 }],
    itemsTotal: 400000, deliveryLabel: 'Livraison romantique', deliveryFee: 180000, total: 580000,
    recipientName: 'Aïssatou', deliveryDate: 'samedi 10 octobre 2026', slot: 'Soirée', identity: 'Dévoilé après livraison',
    card: 'Joyeux anniversaire mon cœur', status: 'Paiement confirmé', orderUrl: 'https://guilove.shop/mes-cadeaux/GLG-261005-04C5E2',
  },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Manrope, Helvetica, Arial, sans-serif' }
const container = { padding: '28px 22px', maxWidth: '560px', margin: '0 auto' }
const h1 = { fontFamily: 'Georgia, serif', fontSize: '26px', color: '#1a1014', margin: '0 0 4px', textAlign: 'center' as const }
const refStyle = { fontSize: '13px', color: '#be123c', textAlign: 'center' as const, margin: '0 0 22px', fontWeight: 'bold' as const }
const text = { fontSize: '15px', color: '#3f3a3c', lineHeight: '1.6', margin: '0 0 16px' }
const small = { fontSize: '12px', color: '#7a7275', lineHeight: '1.5', margin: '0 0 8px' }
const box = { backgroundColor: '#fff6f8', borderRadius: '14px', padding: '14px 16px', margin: '0 0 14px' }
const label = { fontSize: '12px', textTransform: 'uppercase' as const, letterSpacing: '1.5px', color: '#be123c', margin: '0 0 10px', fontWeight: 'bold' as const }
const cell = { fontSize: '14px', color: '#3f3a3c', verticalAlign: 'top' as const }
const cellRight = { ...cell, textAlign: 'right' as const, whiteSpace: 'nowrap' as const }
const muted = { fontSize: '12px', color: '#7a7275' }
const line = { fontSize: '14px', color: '#3f3a3c', margin: '0 0 6px' }
const hr = { borderColor: '#f3d6dd', margin: '10px 0' }
const button = { backgroundColor: '#e11d48', color: '#ffffff', fontSize: '15px', fontWeight: 'bold' as const, borderRadius: '999px', padding: '14px 26px', textDecoration: 'none' }
const slogan = { fontSize: '13px', color: '#be123c', textAlign: 'center' as const, margin: '0 0 4px', fontStyle: 'italic' as const }
const site = { fontSize: '12px', color: '#999999', textAlign: 'center' as const, margin: 0 }

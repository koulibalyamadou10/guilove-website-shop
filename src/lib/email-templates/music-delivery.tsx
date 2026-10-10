import * as React from 'react'
import { Body, Button, Container, Head, Heading, Hr, Html, Img, Preview, Section, Text } from '@react-email/components'
import type { TemplateEntry } from './registry'
import { LOGO_URL } from './code-email'

interface Props { recipientName?: string; occasion?: string; style?: string; reference?: string; listenUrl?: string; validDays?: number }

const MusicDelivery = ({ recipientName = '—', occasion, style, reference = '—', listenUrl = 'https://guilove.shop/musique', validDays = 90 }: Props) => (
  <Html lang="fr" dir="ltr">
    <Head />
    <Preview>Votre chanson pour {recipientName} est prête — GuiLove Music</Preview>
    <Body style={main}>
      <Container style={container}>
        <Img src={LOGO_URL} width="72" height="72" alt="GuiLove" style={{ margin: '0 auto 16px', borderRadius: '18px' }} />
        <Heading style={h1}>Votre chanson est prête 🎵</Heading>
        <Text style={text}>Bonjour,</Text>
        <Text style={text}>Votre chanson personnalisée pour <strong>{recipientName}</strong> a bien été créée. Vous pouvez l’écouter et télécharger le fichier MP3 grâce à votre lien privé ci-dessous.</Text>
        <Section style={box}>
          {occasion ? <Text style={line}>Occasion : <strong>{occasion}</strong></Text> : null}
          {style ? <Text style={line}>Style : <strong>{style}</strong></Text> : null}
          <Text style={line}>Référence : {reference}</Text>
        </Section>
        <Section style={{ textAlign: 'center', margin: '28px 0' }}>
          <Button href={listenUrl} style={button}>Écouter et télécharger</Button>
        </Section>
        <Text style={small}>Ce lien est personnel et valable {validDays} jours. Ne le partagez qu’avec les personnes de votre choix. Vous pouvez demander un nouveau lien depuis la page d’écoute.</Text>
        <Hr style={{ borderColor: '#f3d6dd', margin: '24px 0 12px' }} />
        <Text style={slogan}>Transformez vos émotions en musique.</Text>
        <Text style={site}>GuiLove.shop</Text>
      </Container>
    </Body>
  </Html>
)

export const template = {
  component: MusicDelivery,
  subject: (d: Record<string, any>) => `Votre chanson pour ${d['recipientName'] ?? ''} est prête — GuiLove Music`,
  displayName: 'Livraison GuiLove Music',
  previewData: { recipientName: 'Mariama', occasion: 'Déclaration d’amour', style: 'Afrobeat romantique', reference: 'guilove_music_demo', listenUrl: 'https://guilove.shop/musique/ecoute?ref=demo&t=demo', validDays: 90 },
} satisfies TemplateEntry

const main = { backgroundColor: '#ffffff', fontFamily: 'Manrope, Helvetica, Arial, sans-serif' }
const container = { padding: '28px 24px', maxWidth: '560px', margin: '0 auto' }
const h1 = { fontSize: '24px', color: '#1f1020', textAlign: 'center' as const, margin: '0 0 16px' }
const text = { fontSize: '15px', color: '#3b2a30', lineHeight: '1.6' }
const box = { backgroundColor: '#fff5f7', borderRadius: '14px', padding: '14px 18px', margin: '16px 0' }
const line = { fontSize: '14px', color: '#3b2a30', margin: '4px 0' }
const button = { backgroundColor: '#be123c', color: '#ffffff', borderRadius: '999px', padding: '14px 26px', fontWeight: 'bold', textDecoration: 'none' }
const small = { fontSize: '12px', color: '#7a6066', lineHeight: '1.5' }
const slogan = { fontSize: '13px', color: '#be123c', textAlign: 'center' as const, fontStyle: 'italic' }
const site = { fontSize: '12px', color: '#7a6066', textAlign: 'center' as const }

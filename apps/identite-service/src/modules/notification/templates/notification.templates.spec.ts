import { describe, expect, it } from '@jest/globals';
import { CID_LOGO, echapperHtml } from './email.layout';
import { creerMessage, creerMessageInvitation } from './notification.templates';

describe('Gabarits de notification', () => {
  it('met le code dans le texte et dans l’encadré du HTML', () => {
    const message = creerMessage({
      destinataire: 'a@example.com',
      canal: 'EMAIL',
      code: '479987',
      objet: 'SECOND_FACTEUR',
      langue: 'fr',
    });

    expect(message.sujet).toBe('Code de sécurité LightWay');
    expect(message.texte).toBe(
      'Votre code de sécurité LightWay est : 479987. Il est valable pendant 10 minutes.',
    );
    expect(message.html).toContain('<html lang="fr">');
    expect(message.html).toContain('>Connexion</h1>');
    expect(message.html).toContain('>479987</div>');
    expect(message.html).toContain(`src="cid:${CID_LOGO}"`);
  });

  it('écrit les e-mails de code en anglais', () => {
    const message = creerMessage({
      destinataire: 'a@example.com',
      canal: 'EMAIL',
      code: '123456',
      objet: 'VERIFICATION',
      langue: 'en',
    });

    expect(message.html).toContain('<html lang="en">');
    expect(message.html).toContain('Verify your account');
  });

  it('met le lien d’activation dans le bouton et dans l’encadré, et échappe le prénom', () => {
    const lien = 'https://admin.lightway.cm/activation#jeton=abc&x=1';
    const message = creerMessageInvitation({
      destinataire: 'a@example.com',
      prenom: '<Awa>',
      role: 'ADMINISTRATEUR',
      lien,
      validiteH: 72,
      langue: 'fr',
    });

    expect(message.texte).toContain(lien);
    expect(message.html).toContain(`href="${echapperHtml(lien)}"`);
    expect(message.html).toContain('Activer mon compte');
    expect(message.html).toContain('Bonjour &lt;Awa&gt;,');
    expect(message.html).not.toContain('<Awa>');
    expect(message.html).toContain('valable 72 heures');
  });
});

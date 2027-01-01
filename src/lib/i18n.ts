// Lightweight customer-menu localisation: 12 interface languages + RTL support.
// Item names/descriptions can additionally be translated per restaurant language
// via the translations JSON edited in the menu editor.

export type LangCode = 'en' | 'es' | 'fr' | 'de' | 'it' | 'pt' | 'ar' | 'zh' | 'ja' | 'hi' | 'tr' | 'nl';

export const LANGUAGES: { code: LangCode; label: string; flag?: string; dir: 'ltr' | 'rtl' }[] = [
  { code: 'en', label: 'English', dir: 'ltr' },
  { code: 'es', label: 'Español', dir: 'ltr' },
  { code: 'fr', label: 'Français', dir: 'ltr' },
  { code: 'de', label: 'Deutsch', dir: 'ltr' },
  { code: 'it', label: 'Italiano', dir: 'ltr' },
  { code: 'pt', label: 'Português', dir: 'ltr' },
  { code: 'ar', label: 'العربية', dir: 'rtl' },
  { code: 'zh', label: '中文', dir: 'ltr' },
  { code: 'ja', label: '日本語', dir: 'ltr' },
  { code: 'hi', label: 'हिन्दी', dir: 'ltr' },
  { code: 'tr', label: 'Türkçe', dir: 'ltr' },
  { code: 'nl', label: 'Nederlands', dir: 'ltr' },
];

export const LANGUAGE_CODES = LANGUAGES.map(l => l.code);

export function isLangCode(value: string): value is LangCode {
  return (LANGUAGE_CODES as string[]).includes(value);
}

export function languageMeta(code: string) {
  return LANGUAGES.find(l => l.code === code) || LANGUAGES[0];
}

export function normalizeLanguages(raw: unknown): LangCode[] {
  let list: string[] = [];
  if (Array.isArray(raw)) list = raw.map(String);
  else if (typeof raw === 'string' && raw.trim()) {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) list = parsed.map(String);
      else list = raw.split(',').map(s => s.trim());
    } catch {
      list = raw.split(',').map(s => s.trim());
    }
  }
  const unique = list.filter(isLangCode).filter((c, i, arr) => arr.indexOf(c) === i);
  if (!unique.includes('en') && unique.length === 0) unique.push('en');
  return unique;
}

const en = {
  menu: 'Menu',
  search: 'Search the menu…',
  all: 'All',
  filters: 'Filters',
  chefsPicks: "Chef's picks",
  add: 'Add',
  soldOut: 'Sold out',
  cart: 'Cart',
  viewOrder: 'View order',
  yourOrder: 'Your order',
  howEating: 'How are you eating?',
  dineIn: 'Dine in',
  pickup: 'Pickup',
  delivery: 'Delivery',
  name: 'Name',
  optional: 'optional',
  table: 'Table',
  room: 'Room',
  orderNote: 'Note for the kitchen',
  orderNotePlaceholder: 'Allergies, no onions, extra sauce…',
  subtotal: 'Subtotal',
  placeOrder: 'Place order',
  sending: 'Sending to the kitchen…',
  payAtCounter: 'Pay at the counter · No app needed',
  backToMenu: 'Back to the menu',
  orderConfirmed: 'Order confirmed',
  orderIsIn: 'is in!',
  kitchenHasTicket: 'The kitchen has your ticket. Hang tight — deliciousness incoming.',
  orderStatus: 'Order status',
  pending: 'Received',
  preparing: 'In the kitchen',
  completed: 'Ready',
  cancelled: 'Cancelled',
  orderAgain: 'Order again',
  dismiss: 'Dismiss',
  noResults: 'No dishes match that craving.',
  noResultsHint: 'Try a different search or browse a category.',
  clearSearch: 'Clear search',
  menuUpdating: 'The menu is being plated.',
  menuUpdatingHint: 'Check back in a moment — the kitchen is updating it.',
  viewOnly: 'View only',
  closed: 'Ordering is paused right now — browse the menu and check back soon.',
  rateTitle: 'How was everything?',
  rateSubtitle: 'Tap a star — it means a lot to the kitchen.',
  feedbackPlaceholder: 'Tell us what could be better…',
  sendFeedback: 'Send feedback',
  thanksFeedback: 'Thanks for the feedback!',
  each: 'each',
  resultsFor: 'Results for',
  found: 'found',
  dishes: 'dishes',
  readyWhenYouAre: 'ready when you are',
  language: 'Language',
  allergensNote: 'Allergen labels are provided by the restaurant. Tell your server about any allergies.',
  close: 'Close',
  yourOrderAgain: 'Your last order',
  statusTrack: 'Track your order',
  notePlaceholderShort: 'Add a note — no onions, extra sauce…',
  dietaryLabel: 'Dietary',
  avoidLabel: 'Avoid allergens',
  clearFilters: 'Clear filters',
  chefPickLabel: "Chef's picks",
  trackOrderLabel: 'Track order',
  rateGoogle: 'Rate us on Google',
  itemsLabel: 'items',
  quantity: 'Quantity',
  allergens: 'Allergens',
  addToOrder: 'Add to order',
  updateOrder: 'Update order',
  remove: 'Remove',
  goesWell: 'Goes well with',
  emptyCartTitle: 'Your order is empty.',
  emptyCartHint: 'Add something delicious from the menu.',
  callWaiter: 'Call waiter',
  requestBill: 'Request bill',
  serviceTitle: 'Table service',
  serviceWaiterDesc: 'A team member will come straight to your table.',
  serviceBillDesc: 'We’ll bring the bill to your table.',
  serviceSend: 'Send request',
  serviceSentTitle: 'On our way!',
  serviceSentWaiter: 'A team member is heading to your table.',
  serviceSentBill: 'Your bill is on its way.',
  serviceDone: 'Done',
  serviceError: 'Could not send that request. Try again?',
};

export type TKey = keyof typeof en;
type Overrides = Partial<Record<TKey, string>>;

const translations: Record<LangCode, Overrides> = {
  en: {},
  es: {
    menu: 'Menú', search: 'Buscar en el menú…', all: 'Todo', filters: 'Filtros', chefsPicks: 'Recomendados',
    add: 'Añadir', soldOut: 'Agotado', cart: 'Carrito', viewOrder: 'Ver pedido', yourOrder: 'Tu pedido',
    howEating: '¿Cómo vas a comer?', dineIn: 'En mesa', pickup: 'Para llevar', delivery: 'A domicilio',
    name: 'Nombre', optional: 'opcional', table: 'Mesa', room: 'Habitación', orderNote: 'Nota para la cocina',
    orderNotePlaceholder: 'Alergias, sin cebolla, extra salsa…', subtotal: 'Subtotal', placeOrder: 'Hacer pedido',
    sending: 'Enviando a la cocina…', payAtCounter: 'Paga en el mostrador · Sin apps',
    backToMenu: 'Volver al menú', orderConfirmed: 'Pedido confirmado', orderIsIn: '¡está en marcha!',
    kitchenHasTicket: 'La cocina ya tiene tu comanda. En breve sale lo buenísimo.', orderStatus: 'Estado del pedido',
    pending: 'Recibido', preparing: 'En cocina', completed: 'Listo', cancelled: 'Cancelado',
    orderAgain: 'Pedir otra vez', dismiss: 'Cerrar', noResults: 'No hay platos para esa búsqueda.',
    noResultsHint: 'Prueba otra búsqueda o explora una categoría.', clearSearch: 'Borrar búsqueda',
    menuUpdating: 'La cocina está emplatando el menú.', menuUpdatingHint: 'Vuelve en un momento — lo están actualizando.',
    viewOnly: 'Solo lectura', closed: 'Los pedidos están en pausa — mira el menú y vuelve pronto.',
    rateTitle: '¿Qué tal todo?', rateSubtitle: 'Toca una estrella — significa mucho para la cocina.',
    feedbackPlaceholder: 'Cuéntanos qué podemos mejorar…', sendFeedback: 'Enviar opinión',
    thanksFeedback: '¡Gracias por tu opinión!', each: 'c/u', resultsFor: 'Resultados para', found: 'encontrados',
    dishes: 'platos', readyWhenYouAre: 'cuando quieras', language: 'Idioma',
    allergensNote: 'Los alérgenos los indica el restaurante. Avisa a tu camarero de cualquier alergia.',
    close: 'Cerrar', yourOrderAgain: 'Tu último pedido', statusTrack: 'Sigue tu pedido',
    notePlaceholderShort: 'Nota — sin cebolla, extra salsa…', dietaryLabel: 'Dieta', avoidLabel: 'Evitar alérgenos', clearFilters: 'Quitar filtros', chefPickLabel: 'Recomendados', trackOrderLabel: 'Seguir pedido', rateGoogle: 'Valóranos en Google', itemsLabel: 'artículos',

    quantity: 'Cantidad', allergens: 'Alérgenos', addToOrder: 'Añadir al pedido', updateOrder: 'Actualizar pedido', remove: 'Quitar', goesWell: 'Combina bien con', emptyCartTitle: 'Tu pedido está vacío.', emptyCartHint: 'Añade algo delicioso del menú.', callWaiter: 'Llamar al camarero', requestBill: 'Pedir la cuenta', serviceTitle: 'Servicio en mesa', serviceWaiterDesc: 'Un miembro del equipo irá directo a tu mesa.', serviceBillDesc: 'Llevamos la cuenta a tu mesa.', serviceSend: 'Enviar aviso', serviceSentTitle: '¡En camino!', serviceSentWaiter: 'Un miembro del equipo va hacia tu mesa.', serviceSentBill: 'Tu cuenta está en camino.', serviceDone: 'Hecho', serviceError: 'No se pudo enviar el aviso. ¿Intentarlo de nuevo?',
  },
  fr: {
    menu: 'Menu', search: 'Rechercher dans le menu…', all: 'Tout', filters: 'Filtres', chefsPicks: 'Coups de cœur',
    add: 'Ajouter', soldOut: 'Épuisé', cart: 'Panier', viewOrder: 'Voir la commande', yourOrder: 'Votre commande',
    howEating: 'Comment allez-vous manger ?', dineIn: 'Sur place', pickup: 'À emporter', delivery: 'Livraison',
    name: 'Prénom', optional: 'facultatif', table: 'Table', room: 'Chambre', orderNote: 'Note pour la cuisine',
    orderNotePlaceholder: 'Allergies, sans oignons, sauce en plus…', subtotal: 'Sous-total', placeOrder: 'Commander',
    sending: 'Envoi en cuisine…', payAtCounter: 'Paiement au comptoir · Sans application',
    backToMenu: 'Retour au menu', orderConfirmed: 'Commande confirmée', orderIsIn: 'est lancée !',
    kitchenHasTicket: 'La cuisine a reçu votre ticket. Patience — ça arrive.', orderStatus: 'Suivi de commande',
    pending: 'Reçue', preparing: 'En cuisine', completed: 'Prête', cancelled: 'Annulée',
    orderAgain: 'Recommander', dismiss: 'Fermer', noResults: 'Aucun plat ne correspond.',
    noResultsHint: 'Essayez une autre recherche ou parcourez une catégorie.', clearSearch: 'Effacer la recherche',
    menuUpdating: 'Le menu est en cours de dressage.', menuUpdatingHint: 'Revenez dans un instant — la cuisine le met à jour.',
    viewOnly: 'Lecture seule', closed: 'Les commandes sont en pause — consultez le menu et revenez bientôt.',
    rateTitle: 'Comment était-ce ?', rateSubtitle: 'Touchez une étoile — cela compte pour la cuisine.',
    feedbackPlaceholder: 'Dites-nous ce que nous pouvons améliorer…', sendFeedback: 'Envoyer',
    thanksFeedback: 'Merci pour votre retour !', each: 'l’unité', resultsFor: 'Résultats pour', found: 'trouvés',
    dishes: 'plats', readyWhenYouAre: 'quand vous voulez', language: 'Langue',
    allergensNote: 'Les allergènes sont indiqués par le restaurant. Signalez toute allergie à votre serveur.',
    close: 'Fermer', yourOrderAgain: 'Votre dernière commande', statusTrack: 'Suivre ma commande',
    notePlaceholderShort: 'Note — sans oignons, sauce en plus…', dietaryLabel: 'Régime', avoidLabel: 'Éviter les allergènes', clearFilters: 'Effacer les filtres', chefPickLabel: 'Coups de cœur', trackOrderLabel: 'Suivre la commande', rateGoogle: 'Notez-nous sur Google', itemsLabel: 'articles',

    quantity: 'Quantité', allergens: 'Allergènes', addToOrder: 'Ajouter à la commande', updateOrder: 'Mettre à jour', remove: 'Retirer', goesWell: 'Parfait avec', emptyCartTitle: 'Votre commande est vide.', emptyCartHint: 'Ajoutez quelque chose de délicieux depuis le menu.', callWaiter: 'Appeler un serveur', requestBill: 'Demander l’addition', serviceTitle: 'Service à table', serviceWaiterDesc: 'Un membre de l’équipe arrive tout de suite à votre table.', serviceBillDesc: 'Nous apportons l’addition à votre table.', serviceSend: 'Envoyer', serviceSentTitle: 'On arrive !', serviceSentWaiter: 'Un membre de l’équipe arrive à votre table.', serviceSentBill: 'Votre addition arrive.', serviceDone: 'Terminé', serviceError: 'Impossible d’envoyer la demande. Réessayer ?',
  },
  de: {
    menu: 'Speisekarte', search: 'Speisekarte durchsuchen…', all: 'Alle', filters: 'Filter', chefsPicks: 'Chef-Empfehlungen',
    add: 'Hinzufügen', soldOut: 'Ausverkauft', cart: 'Warenkorb', viewOrder: 'Bestellung ansehen', yourOrder: 'Deine Bestellung',
    howEating: 'Wie möchtest du essen?', dineIn: 'Vor Ort', pickup: 'Abholung', delivery: 'Lieferung',
    name: 'Name', optional: 'optional', table: 'Tisch', room: 'Zimmer', orderNote: 'Hinweis an die Küche',
    orderNotePlaceholder: 'Allergien, ohne Zwiebeln, extra Sauce…', subtotal: 'Zwischensumme', placeOrder: 'Bestellen',
    sending: 'Wird an die Küche gesendet…', payAtCounter: 'Zahlung am Tresen · Keine App nötig',
    backToMenu: 'Zurück zur Karte', orderConfirmed: 'Bestellung bestätigt', orderIsIn: 'ist draußen!',
    kitchenHasTicket: 'Die Küche hat deinen Bon. Gleich kommt etwas Leckeres.', orderStatus: 'Bestellstatus',
    pending: 'Eingegangen', preparing: 'In der Küche', completed: 'Fertig', cancelled: 'Storniert',
    orderAgain: 'Nochmal bestellen', dismiss: 'Schließen', noResults: 'Keine Gerichte gefunden.',
    noResultsHint: 'Versuche eine andere Suche oder stöbere in einer Kategorie.', clearSearch: 'Suche löschen',
    menuUpdating: 'Die Karte wird gerade angerichtet.', menuUpdatingHint: 'Schau gleich noch einmal vorbei — die Küche aktualisiert sie.',
    viewOnly: 'Nur Ansicht', closed: 'Bestellungen pausieren gerade — schau dir die Karte an und komm bald wieder.',
    rateTitle: 'Wie war es?', rateSubtitle: 'Tippe auf einen Stern — das bedeutet der Küche viel.',
    feedbackPlaceholder: 'Sag uns, was besser sein könnte…', sendFeedback: 'Feedback senden',
    thanksFeedback: 'Danke für dein Feedback!', each: 'pro Stück', resultsFor: 'Ergebnisse für', found: 'gefunden',
    dishes: 'Gerichte', readyWhenYouAre: 'wenn du bereit bist', language: 'Sprache',
    allergensNote: 'Allergenangaben stammen vom Restaurant. Melde Allergien bitte beim Personal.',
    close: 'Schließen', yourOrderAgain: 'Deine letzte Bestellung', statusTrack: 'Bestellung verfolgen',
    notePlaceholderShort: 'Notiz — ohne Zwiebeln, extra Sauce…', dietaryLabel: 'Ernährung', avoidLabel: 'Allergene vermeiden', clearFilters: 'Filter zurücksetzen', chefPickLabel: 'Chef-Empfehlungen', trackOrderLabel: 'Bestellung verfolgen', rateGoogle: 'Auf Google bewerten', itemsLabel: 'Artikel',

    quantity: 'Menge', allergens: 'Allergene', addToOrder: 'Zur Bestellung', updateOrder: 'Bestellung aktualisieren', remove: 'Entfernen', goesWell: 'Passt gut zu', emptyCartTitle: 'Deine Bestellung ist leer.', emptyCartHint: 'Füge etwas Leckeres aus der Karte hinzu.', callWaiter: 'Kellner rufen', requestBill: 'Rechnung anfordern', serviceTitle: 'Service am Tisch', serviceWaiterDesc: 'Ein Teammitglied kommt direkt an deinen Tisch.', serviceBillDesc: 'Wir bringen die Rechnung an deinen Tisch.', serviceSend: 'Anfrage senden', serviceSentTitle: 'Wir kommen!', serviceSentWaiter: 'Ein Teammitglied ist auf dem Weg zu deinem Tisch.', serviceSentBill: 'Deine Rechnung ist unterwegs.', serviceDone: 'Fertig', serviceError: 'Anfrage konnte nicht gesendet werden. Nochmal?',
  },
  it: {
    menu: 'Menu', search: 'Cerca nel menu…', all: 'Tutto', filters: 'Filtri', chefsPicks: 'Scelti dallo chef',
    add: 'Aggiungi', soldOut: 'Esaurito', cart: 'Carrello', viewOrder: 'Vedi ordine', yourOrder: 'Il tuo ordine',
    howEating: 'Come vuoi mangiare?', dineIn: 'Al tavolo', pickup: 'Da asporto', delivery: 'Consegna',
    name: 'Nome', optional: 'facoltativo', table: 'Tavolo', room: 'Camera', orderNote: 'Nota per la cucina',
    orderNotePlaceholder: 'Allergie, senza cipolla, salsa in più…', subtotal: 'Subtotale', placeOrder: 'Invia ordine',
    sending: 'Invio in cucina…', payAtCounter: 'Paghi al banco · Nessuna app',
    backToMenu: 'Torna al menu', orderConfirmed: 'Ordine confermato', orderIsIn: 'è partito!',
    kitchenHasTicket: 'La cucina ha la tua comanda. Resisti — sta per arrivare.', orderStatus: 'Stato ordine',
    pending: 'Ricevuto', preparing: 'In cucina', completed: 'Pronto', cancelled: 'Annullato',
    orderAgain: 'Ordina di nuovo', dismiss: 'Chiudi', noResults: 'Nessun piatto trovato.',
    noResultsHint: 'Prova un’altra ricerca o sfoglia una categoria.', clearSearch: 'Cancella ricerca',
    menuUpdating: 'Stiamo impiattando il menu.', menuUpdatingHint: 'Torna tra un attimo — la cucina lo sta aggiornando.',
    viewOnly: 'Solo lettura', closed: 'Gli ordini sono in pausa — guarda il menu e torna presto.',
    rateTitle: 'Com’è andata?', rateSubtitle: 'Tocca una stella — per la cucina conta molto.',
    feedbackPlaceholder: 'Dicci cosa possiamo migliorare…', sendFeedback: 'Invia feedback',
    thanksFeedback: 'Grazie per il feedback!', each: 'cad.', resultsFor: 'Risultati per', found: 'trovati',
    dishes: 'piatti', readyWhenYouAre: 'quando vuoi', language: 'Lingua',
    allergensNote: 'Gli allergeni sono indicati dal ristorante. Segnala le allergie al personale.',
    close: 'Chiudi', yourOrderAgain: 'Il tuo ultimo ordine', statusTrack: 'Traccia il tuo ordine',
    notePlaceholderShort: 'Nota — senza cipolla, salsa in più…', dietaryLabel: 'Dieta', avoidLabel: 'Evita allergeni', clearFilters: 'Rimuovi filtri', chefPickLabel: 'Scelti dallo chef', trackOrderLabel: 'Traccia ordine', rateGoogle: 'Valutaci su Google', itemsLabel: 'articoli',

    quantity: 'Quantità', allergens: 'Allergeni', addToOrder: 'Aggiungi all’ordine', updateOrder: 'Aggiorna ordine', remove: 'Rimuovi', goesWell: 'Si sposa con', emptyCartTitle: 'Il tuo ordine è vuoto.', emptyCartHint: 'Aggiungi qualcosa di buono dal menù.', callWaiter: 'Chiama il cameriere', requestBill: 'Chiedi il conto', serviceTitle: 'Servizio al tavolo', serviceWaiterDesc: 'Un membro del team arriva subito al tuo tavolo.', serviceBillDesc: 'Portiamo il conto al tuo tavolo.', serviceSend: 'Invia richiesta', serviceSentTitle: 'Arriviamo!', serviceSentWaiter: 'Un membro del team è in arrivo al tuo tavolo.', serviceSentBill: 'Il conto è in arrivo.', serviceDone: 'Fatto', serviceError: 'Impossibile inviare la richiesta. Riprova?',
  },
  pt: {
    menu: 'Menu', search: 'Buscar no menu…', all: 'Tudo', filters: 'Filtros', chefsPicks: 'Escolhas do chef',
    add: 'Adicionar', soldOut: 'Esgotado', cart: 'Carrinho', viewOrder: 'Ver pedido', yourOrder: 'Seu pedido',
    howEating: 'Como você vai comer?', dineIn: 'Na mesa', pickup: 'Retirada', delivery: 'Entrega',
    name: 'Nome', optional: 'opcional', table: 'Mesa', room: 'Quarto', orderNote: 'Observação para a cozinha',
    orderNotePlaceholder: 'Alergias, sem cebola, molho extra…', subtotal: 'Subtotal', placeOrder: 'Fazer pedido',
    sending: 'Enviando para a cozinha…', payAtCounter: 'Pague no balcão · Sem aplicativo',
    backToMenu: 'Voltar ao menu', orderConfirmed: 'Pedido confirmado', orderIsIn: 'está confirmado!',
    kitchenHasTicket: 'A cozinha já recebeu seu pedido. Aguarde — já está chegando.', orderStatus: 'Status do pedido',
    pending: 'Recebido', preparing: 'Na cozinha', completed: 'Pronto', cancelled: 'Cancelado',
    orderAgain: 'Pedir novamente', dismiss: 'Fechar', noResults: 'Nenhum prato encontrado.',
    noResultsHint: 'Tente outra busca ou explore uma categoria.', clearSearch: 'Limpar busca',
    menuUpdating: 'O menu está sendo montado.', menuUpdatingHint: 'Volte em instantes — a cozinha está atualizando.',
    viewOnly: 'Somente leitura', closed: 'Os pedidos estão pausados — veja o menu e volte em breve.',
    rateTitle: 'Como foi tudo?', rateSubtitle: 'Toque numa estrela — significa muito para a cozinha.',
    feedbackPlaceholder: 'Conte o que podemos melhorar…', sendFeedback: 'Enviar feedback',
    thanksFeedback: 'Obrigado pelo feedback!', each: 'cada', resultsFor: 'Resultados para', found: 'encontrados',
    dishes: 'pratos', readyWhenYouAre: 'quando quiser', language: 'Idioma',
    allergensNote: 'Os alérgenos são informados pelo restaurante. Avise sua equipe sobre alergias.',
    close: 'Fechar', yourOrderAgain: 'Seu último pedido', statusTrack: 'Acompanhar pedido',
    notePlaceholderShort: 'Nota — sem cebola, molho extra…', dietaryLabel: 'Dieta', avoidLabel: 'Evitar alérgenos', clearFilters: 'Limpar filtros', chefPickLabel: 'Escolhas do chef', trackOrderLabel: 'Acompanhar pedido', rateGoogle: 'Avalie-nos no Google', itemsLabel: 'itens',

    quantity: 'Quantidade', allergens: 'Alérgenos', addToOrder: 'Adicionar ao pedido', updateOrder: 'Atualizar pedido', remove: 'Remover', goesWell: 'Combina com', emptyCartTitle: 'Seu pedido está vazio.', emptyCartHint: 'Adicione algo delicioso do menu.', callWaiter: 'Chamar garçom', requestBill: 'Pedir a conta', serviceTitle: 'Atendimento na mesa', serviceWaiterDesc: 'Um membro da equipe irá direto à sua mesa.', serviceBillDesc: 'Levaremos a conta à sua mesa.', serviceSend: 'Enviar pedido', serviceSentTitle: 'A caminho!', serviceSentWaiter: 'Um membro da equipe está indo até sua mesa.', serviceSentBill: 'Sua conta está a caminho.', serviceDone: 'Pronto', serviceError: 'Não foi possível enviar. Tentar de novo?',
  },
  ar: {
    menu: 'القائمة', search: 'ابحث في القائمة…', all: 'الكل', filters: 'التصفية', chefsPicks: 'اختيارات الشيف',
    add: 'أضف', soldOut: 'نفد', cart: 'السلة', viewOrder: 'عرض الطلب', yourOrder: 'طلبك',
    howEating: 'كيف ستتناول طعامك؟', dineIn: 'في المطعم', pickup: 'استلام', delivery: 'توصيل',
    name: 'الاسم', optional: 'اختياري', table: 'الطاولة', room: 'الغرفة', orderNote: 'ملاحظة للمطبخ',
    orderNotePlaceholder: 'حساسية، بدون بصل، صلصة إضافية…', subtotal: 'المجموع الفرعي', placeOrder: 'تأكيد الطلب',
    sending: 'جارٍ الإرسال إلى المطبخ…', payAtCounter: 'الدفع عند الكاشير · بدون تطبيق',
    backToMenu: 'العودة إلى القائمة', orderConfirmed: 'تم تأكيد الطلب', orderIsIn: 'تم استلامه!',
    kitchenHasTicket: 'المطبخ يستلم طلبك الآن. لحظات وستصلك الوجبة.', orderStatus: 'حالة الطلب',
    pending: 'تم الاستلام', preparing: 'في المطبخ', completed: 'جاهز', cancelled: 'ملغي',
    orderAgain: 'اطلب مرة أخرى', dismiss: 'إغلاق', noResults: 'لا توجد أطباق مطابقة.',
    noResultsHint: 'جرّب بحثًا آخر أو تصفّح الأقسام.', clearSearch: 'مسح البحث',
    menuUpdating: 'يتم تجهيز القائمة.', menuUpdatingHint: 'عد بعد لحظات — المطبخ يحدّثها الآن.',
    viewOnly: 'للعرض فقط', closed: 'الطلبات متوقفة مؤقتًا — تصفّح القائمة وعُد قريبًا.',
    rateTitle: 'كيف كانت التجربة؟', rateSubtitle: 'اضغط على نجمة — تعني الكثير للمطبخ.',
    feedbackPlaceholder: 'أخبرنا بما يمكن تحسينه…', sendFeedback: 'إرسال الملاحظات',
    thanksFeedback: 'شكرًا على ملاحظاتك!', each: 'للقطعة', resultsFor: 'نتائج البحث عن', found: 'نتيجة',
    dishes: 'طبق', readyWhenYouAre: 'عندما تكون جاهزًا', language: 'اللغة',
    allergensNote: 'معلومات مسببات الحساسية مقدمة من المطعم. أخبر الموظفين بأي حساسية لديك.',
    close: 'إغلاق', yourOrderAgain: 'طلبك الأخير', statusTrack: 'تتبّع طلبك',
    notePlaceholderShort: 'ملاحظة — بدون بصل، صلصة إضافية…', dietaryLabel: 'النظام الغذائي', avoidLabel: 'تجنّب مسببات الحساسية', clearFilters: 'مسح التصفية', chefPickLabel: 'اختيارات الشيف', trackOrderLabel: 'تتبّع الطلب', rateGoogle: 'قيّمنا على Google', itemsLabel: 'عناصر',

    quantity: 'الكمية', allergens: 'مسببات الحساسية', addToOrder: 'أضف إلى الطلب', updateOrder: 'تحديث الطلب', remove: 'إزالة', goesWell: 'يناسب معه', emptyCartTitle: 'طلبك فارغ.', emptyCartHint: 'أضف شيئًا لذيذًا من القائمة.', callWaiter: 'نداء النادل', requestBill: 'طلب الحساب', serviceTitle: 'خدمة الطاولة', serviceWaiterDesc: 'سيصل أحد أفراد الفريق إلى طاولتك مباشرة.', serviceBillDesc: 'سنحضر الحساب إلى طاولتك.', serviceSend: 'إرسال الطلب', serviceSentTitle: 'في الطريق!', serviceSentWaiter: 'أحد أفراد الفريق متجه إلى طاولتك.', serviceSentBill: 'الحساب في الطريق إليك.', serviceDone: 'تم', serviceError: 'تعذر إرسال الطلب. حاول مرة أخرى؟',
  },
  zh: {
    menu: '菜单', search: '搜索菜单…', all: '全部', filters: '筛选', chefsPicks: '主厨推荐',
    add: '加入', soldOut: '已售罄', cart: '购物车', viewOrder: '查看订单', yourOrder: '您的订单',
    howEating: '您打算怎么用餐？', dineIn: '堂食', pickup: '自取', delivery: '外送',
    name: '称呼', optional: '选填', table: '桌号', room: '房间号', orderNote: '给厨房的备注',
    orderNotePlaceholder: '过敏信息、不要葱、多加酱…', subtotal: '小计', placeOrder: '提交订单',
    sending: '正在发送到厨房…', payAtCounter: '柜台付款 · 无需下载应用',
    backToMenu: '返回菜单', orderConfirmed: '订单已确认', orderIsIn: '已下单！',
    kitchenHasTicket: '厨房已收到订单，请稍候，美味马上就好。', orderStatus: '订单状态',
    pending: '已接收', preparing: '制作中', completed: '已完成', cancelled: '已取消',
    orderAgain: '再来一单', dismiss: '关闭', noResults: '没有找到相关菜品。',
    noResultsHint: '换个关键词，或浏览分类。', clearSearch: '清除搜索',
    menuUpdating: '菜单正在更新中。', menuUpdatingHint: '请稍后再来——厨房正在更新菜单。',
    viewOnly: '仅浏览', closed: '暂时停止接单——欢迎浏览菜单，稍后再来。',
    rateTitle: '用餐体验如何？', rateSubtitle: '点亮星星——对厨房意义重大。',
    feedbackPlaceholder: '告诉我们哪里可以做得更好…', sendFeedback: '提交反馈',
    thanksFeedback: '感谢您的反馈！', each: '/份', resultsFor: '搜索结果：', found: '个结果',
    dishes: '道菜', readyWhenYouAre: '随时为您准备', language: '语言',
    allergensNote: '过敏原信息由餐厅提供，如有过敏请告知服务员。',
    close: '关闭', yourOrderAgain: '您的上一单', statusTrack: '追踪订单',
    notePlaceholderShort: '备注——不要葱、多加酱…', dietaryLabel: '饮食', avoidLabel: '避开过敏原', clearFilters: '清除筛选', chefPickLabel: '主厨推荐', trackOrderLabel: '追踪订单', rateGoogle: '在 Google 上评价我们', itemsLabel: '件',

    quantity: '数量', allergens: '过敏原', addToOrder: '加入订单', updateOrder: '更新订单', remove: '移除', goesWell: '搭配推荐', emptyCartTitle: '您的订单是空的。', emptyCartHint: '从菜单中添加一些美味吧。', callWaiter: '呼叫服务员', requestBill: '请求结账', serviceTitle: '桌边服务', serviceWaiterDesc: '服务员将直接来到您的桌边。', serviceBillDesc: '我们会把账单送到您的桌边。', serviceSend: '发送请求', serviceSentTitle: '马上到！', serviceSentWaiter: '服务员正在前往您的桌边。', serviceSentBill: '账单正在送来。', serviceDone: '完成', serviceError: '请求发送失败，请重试。',
  },
  ja: {
    menu: 'メニュー', search: 'メニューを検索…', all: 'すべて', filters: '絞り込み', chefsPicks: 'シェフのおすすめ',
    add: '追加', soldOut: '売り切れ', cart: 'カート', viewOrder: '注文を見る', yourOrder: 'ご注文内容',
    howEating: 'お召し上がり方', dineIn: '店内', pickup: 'テイクアウト', delivery: '配達',
    name: 'お名前', optional: '任意', table: 'テーブル', room: 'ルーム', orderNote: 'キッチンへのメモ',
    orderNotePlaceholder: 'アレルギー、ネギ抜き、ソース多め…', subtotal: '小計', placeOrder: '注文する',
    sending: 'キッチンへ送信中…', payAtCounter: 'お会計はカウンターで · アプリ不要',
    backToMenu: 'メニューに戻る', orderConfirmed: 'ご注文を確認しました', orderIsIn: 'を受け付けました！',
    kitchenHasTicket: 'キッチンにオーダーが届きました。もうすぐお届けします。', orderStatus: '注文状況',
    pending: '受付済み', preparing: '調理中', completed: '準備完了', cancelled: 'キャンセル',
    orderAgain: 'もう一度注文', dismiss: '閉じる', noResults: '該当する料理がありません。',
    noResultsHint: '別のキーワードで検索するか、カテゴリを見てください。', clearSearch: '検索をクリア',
    menuUpdating: 'メニューを準備中です。', menuUpdatingHint: '少ししてからもう一度ご覧ください。',
    viewOnly: '閲覧のみ', closed: '現在注文を一時停止しています。メニューをご覧になり、また後ほどどうぞ。',
    rateTitle: 'いかがでしたか？', rateSubtitle: '星をタップ — キッチンの励みになります。',
    feedbackPlaceholder: '改善点があれば教えてください…', sendFeedback: 'フィードバックを送る',
    thanksFeedback: 'ご意見ありがとうございます！', each: '/点', resultsFor: '検索結果：', found: '件',
    dishes: '品', readyWhenYouAre: 'いつでもどうぞ', language: '言語',
    allergensNote: 'アレルギー情報は店舗によるものです。アレルギーがある方はスタッフへお伝えください。',
    close: '閉じる', yourOrderAgain: '前回のご注文', statusTrack: '注文を追跡',
    notePlaceholderShort: 'メモ — ネギ抜き、ソース多め…', dietaryLabel: '食事制限', avoidLabel: 'アレルゲンを除外', clearFilters: '絞り込みを解除', chefPickLabel: 'シェフのおすすめ', trackOrderLabel: '注文を追跡', rateGoogle: 'Googleで評価', itemsLabel: '点',

    quantity: '数量', allergens: 'アレルゲン', addToOrder: '注文に追加', updateOrder: '注文を更新', remove: '削除', goesWell: '相性抜群', emptyCartTitle: 'ご注文はまだ空です。', emptyCartHint: 'メニューからお好きな料理を追加しましょう。', callWaiter: 'スタッフを呼ぶ', requestBill: 'お会計をお願いする', serviceTitle: 'テーブルサービス', serviceWaiterDesc: 'スタッフがすぐにお席へ伺います。', serviceBillDesc: 'お会計をお席へお持ちします。', serviceSend: 'リクエストを送信', serviceSentTitle: 'すぐ伺います！', serviceSentWaiter: 'スタッフがお席へ向かっています。', serviceSentBill: 'お会計をお持ちします。', serviceDone: '完了', serviceError: 'リクエストを送信できませんでした。もう一度お試しください。',
  },
  hi: {
    menu: 'मेन्यू', search: 'मेन्यू खोजें…', all: 'सभी', filters: 'फ़िल्टर', chefsPicks: 'शेफ़ की पसंद',
    add: 'जोड़ें', soldOut: 'खत्म', cart: 'कार्ट', viewOrder: 'ऑर्डर देखें', yourOrder: 'आपका ऑर्डर',
    howEating: 'आप कैसे खाएँगे?', dineIn: 'यहीं बैठकर', pickup: 'पिकअप', delivery: 'डिलीवरी',
    name: 'नाम', optional: 'वैकल्पिक', table: 'टेबल', room: 'कमरा', orderNote: 'किचन के लिए नोट',
    orderNotePlaceholder: 'एलर्जी, प्याज़ नहीं, ज़्यादा सॉस…', subtotal: 'उप-योग', placeOrder: 'ऑर्डर करें',
    sending: 'किचन को भेजा जा रहा है…', payAtCounter: 'काउंटर पर भुगतान · ऐप की ज़रूरत नहीं',
    backToMenu: 'मेन्यू पर वापस', orderConfirmed: 'ऑर्डर की पुष्टि हुई', orderIsIn: 'चला गया!',
    kitchenHasTicket: 'किचन को आपका ऑर्डर मिल गया है। थोड़ी देर — स्वादिष्ट खाना आ रहा है।', orderStatus: 'ऑर्डर की स्थिति',
    pending: 'मिल गया', preparing: 'किचन में', completed: 'तैयार', cancelled: 'रद्द',
    orderAgain: 'फिर ऑर्डर करें', dismiss: 'बंद करें', noResults: 'कोई व्यंजन नहीं मिला।',
    noResultsHint: 'दूसरा शब्द खोजें या कोई श्रेणी देखें।', clearSearch: 'खोज साफ़ करें',
    menuUpdating: 'मेन्यू तैयार किया जा रहा है।', menuUpdatingHint: 'कुछ देर बाद देखें — किचन इसे अपडेट कर रहा है।',
    viewOnly: 'केवल देखें', closed: 'अभी ऑर्डर रुके हुए हैं — मेन्यू देखें और थोड़ी देर बाद आएँ।',
    rateTitle: 'खाना कैसा लगा?', rateSubtitle: 'स्टार दबाएँ — किचन के लिए बहुत मायने रखता है।',
    feedbackPlaceholder: 'बताएँ क्या बेहतर हो सकता है…', sendFeedback: 'फ़ीडबैक भेजें',
    thanksFeedback: 'फ़ीडबैक के लिए धन्यवाद!', each: 'प्रति', resultsFor: 'खोज परिणाम:', found: 'मिले',
    dishes: 'व्यंजन', readyWhenYouAre: 'जब आप तैयार हों', language: 'भाषा',
    allergensNote: 'एलर्जन जानकारी रेस्टोरेंट द्वारा दी गई है। किसी भी एलर्जी की सूचना स्टाफ़ को दें।',
    close: 'बंद करें', yourOrderAgain: 'आपका पिछला ऑर्डर', statusTrack: 'ऑर्डर ट्रैक करें',
    notePlaceholderShort: 'नोट — प्याज़ नहीं, ज़्यादा सॉस…', dietaryLabel: 'आहार', avoidLabel: 'एलर्जन से बचें', clearFilters: 'फ़िल्टर हटाएँ', chefPickLabel: 'शेफ़ की पसंद', trackOrderLabel: 'ऑर्डर ट्रैक करें', rateGoogle: 'Google पर रेट करें', itemsLabel: 'आइटम',

    quantity: 'मात्रा', allergens: 'एलर्जी', addToOrder: 'ऑर्डर में जोड़ें', updateOrder: 'ऑर्डर अपडेट करें', remove: 'हटाएँ', goesWell: 'इसके साथ बढ़िया', emptyCartTitle: 'आपका ऑर्डर खाली है।', emptyCartHint: 'मेन्यू से कुछ स्वादिष्ट जोड़ें।', callWaiter: 'वेटर बुलाएँ', requestBill: 'बिल मँगाएँ', serviceTitle: 'टेबल सेवा', serviceWaiterDesc: 'हमारा सदस्य सीधे आपकी टेबल पर आएगा।', serviceBillDesc: 'हम बिल आपकी टेबल पर लाएँगे।', serviceSend: 'अनुरोध भेजें', serviceSentTitle: 'हम आ रहे हैं!', serviceSentWaiter: 'हमारा सदस्य आपकी टेबल की ओर आ रहा है।', serviceSentBill: 'आपका बिल आ रहा है।', serviceDone: 'हो गया', serviceError: 'अनुरोध भेजा नहीं जा सका। फिर कोशिश करें?',
  },
  tr: {
    menu: 'Menü', search: 'Menüde ara…', all: 'Tümü', filters: 'Filtreler', chefsPicks: 'Şefin seçimleri',
    add: 'Ekle', soldOut: 'Tükendi', cart: 'Sepet', viewOrder: 'Siparişi gör', yourOrder: 'Siparişin',
    howEating: 'Nasıl yiyeceksin?', dineIn: 'Masada', pickup: 'Gel al', delivery: 'Teslimat',
    name: 'İsim', optional: 'isteğe bağlı', table: 'Masa', room: 'Oda', orderNote: 'Mutfak için not',
    orderNotePlaceholder: 'Alerjiler, soğansız, ekstra sos…', subtotal: 'Ara toplam', placeOrder: 'Sipariş ver',
    sending: 'Mutfağa gönderiliyor…', payAtCounter: 'Kasada öde · Uygulama gerekmez',
    backToMenu: 'Menüye dön', orderConfirmed: 'Sipariş onaylandı', orderIsIn: 'alındı!',
    kitchenHasTicket: 'Mutfak siparişini aldı. Birazdan nefis bir şeyler geliyor.', orderStatus: 'Sipariş durumu',
    pending: 'Alındı', preparing: 'Mutfakta', completed: 'Hazır', cancelled: 'İptal edildi',
    orderAgain: 'Tekrar sipariş ver', dismiss: 'Kapat', noResults: 'Aramanla eşleşen yemek yok.',
    noResultsHint: 'Farklı bir arama dene veya bir kategoriye göz at.', clearSearch: 'Aramayı temizle',
    menuUpdating: 'Menü hazırlanıyor.', menuUpdatingHint: 'Birazdan tekrar bak — mutfak güncelliyor.',
    viewOnly: 'Sadece görüntüle', closed: 'Siparişler şu an duraklatıldı — menüye göz at, yakında tekrar gel.',
    rateTitle: 'Her şey nasıldı?', rateSubtitle: 'Bir yıldıza dokun — mutfak için çok değerli.',
    feedbackPlaceholder: 'Neyi geliştirebileceğimizi söyle…', sendFeedback: 'Geri bildirim gönder',
    thanksFeedback: 'Geri bildirimin için teşekkürler!', each: 'adet', resultsFor: 'Sonuçlar:', found: 'bulundu',
    dishes: 'yemek', readyWhenYouAre: 'hazır olduğunda', language: 'Dil',
    allergensNote: 'Alerjen bilgileri restoran tarafından sağlanır. Alerjinizi personele bildirin.',
    close: 'Kapat', yourOrderAgain: 'Son siparişin', statusTrack: 'Siparişini takip et',
    notePlaceholderShort: 'Not — soğansız, ekstra sos…', dietaryLabel: 'Beslenme', avoidLabel: 'Alerjenlerden kaçın', clearFilters: 'Filtreleri temizle', chefPickLabel: 'Şefin seçimleri', trackOrderLabel: 'Siparişi takip et', rateGoogle: 'Google’da bizi değerlendir', itemsLabel: 'ürün',

    quantity: 'Adet', allergens: 'Alerjenler', addToOrder: 'Siparişe ekle', updateOrder: 'Siparişi güncelle', remove: 'Kaldır', goesWell: 'Yakışır', emptyCartTitle: 'Siparişiniz boş.', emptyCartHint: 'Menüden lezzetli bir şeyler ekleyin.', callWaiter: 'Garson çağır', requestBill: 'Hesap iste', serviceTitle: 'Masa servisi', serviceWaiterDesc: 'Bir ekip üyesi doğrudan masanıza gelecek.', serviceBillDesc: 'Hesabı masanıza getireceğiz.', serviceSend: 'İstek gönder', serviceSentTitle: 'Geliyoruz!', serviceSentWaiter: 'Bir ekip üyesi masanıza geliyor.', serviceSentBill: 'Hesabınız yolda.', serviceDone: 'Tamam', serviceError: 'İstek gönderilemedi. Tekrar deneyin?',
  },
  nl: {
    menu: 'Menu', search: 'Zoek in het menu…', all: 'Alles', filters: 'Filters', chefsPicks: 'Chef’s keuzes',
    add: 'Toevoegen', soldOut: 'Uitverkocht', cart: 'Mand', viewOrder: 'Bekijk bestelling', yourOrder: 'Jouw bestelling',
    howEating: 'Hoe ga je eten?', dineIn: 'Aan tafel', pickup: 'Afhalen', delivery: 'Bezorgen',
    name: 'Naam', optional: 'optioneel', table: 'Tafel', room: 'Kamer', orderNote: 'Opmerking voor de keuken',
    orderNotePlaceholder: 'Allergieën, geen ui, extra saus…', subtotal: 'Subtotaal', placeOrder: 'Bestelling plaatsen',
    sending: 'Naar de keuken sturen…', payAtCounter: 'Betalen bij de balie · Geen app nodig',
    backToMenu: 'Terug naar het menu', orderConfirmed: 'Bestelling bevestigd', orderIsIn: 'staat klaar!',
    kitchenHasTicket: 'De keuken heeft je bon. Even geduld — het lekkers komt eraan.', orderStatus: 'Bestelstatus',
    pending: 'Ontvangen', preparing: 'In de keuken', completed: 'Klaar', cancelled: 'Geannuleerd',
    orderAgain: 'Opnieuw bestellen', dismiss: 'Sluiten', noResults: 'Geen gerechten gevonden.',
    noResultsHint: 'Probeer een andere zoekterm of bekijk een categorie.', clearSearch: 'Zoekopdracht wissen',
    menuUpdating: 'Het menu wordt opgemaakt.', menuUpdatingHint: 'Kom zo terug — de keuken werkt het bij.',
    viewOnly: 'Alleen bekijken', closed: 'Bestellen is tijdelijk gepauzeerd — bekijk het menu en kom snel terug.',
    rateTitle: 'Hoe was het?', rateSubtitle: 'Tik op een ster — de keuken waardeert het enorm.',
    feedbackPlaceholder: 'Vertel ons wat beter kan…', sendFeedback: 'Feedback versturen',
    thanksFeedback: 'Bedankt voor je feedback!', each: 'per stuk', resultsFor: 'Resultaten voor', found: 'gevonden',
    dishes: 'gerechten', readyWhenYouAre: 'wanneer jij wilt', language: 'Taal',
    allergensNote: 'Allergenen worden aangegeven door het restaurant. Meld allergieën bij het personeel.',
    close: 'Sluiten', yourOrderAgain: 'Je vorige bestelling', statusTrack: 'Volg je bestelling',
    notePlaceholderShort: 'Notitie — geen ui, extra saus…', dietaryLabel: 'Dieet', avoidLabel: 'Allergenen vermijden', clearFilters: 'Filters wissen', chefPickLabel: 'Chef’s keuzes', trackOrderLabel: 'Bestelling volgen', rateGoogle: 'Beoordeel ons op Google', itemsLabel: 'items',

    quantity: 'Aantal', allergens: 'Allergenen', addToOrder: 'Toevoegen aan bestelling', updateOrder: 'Bestelling bijwerken', remove: 'Verwijderen', goesWell: 'Past goed bij', emptyCartTitle: 'Je bestelling is leeg.', emptyCartHint: 'Voeg iets lekkers toe uit het menu.', callWaiter: 'Ober roepen', requestBill: 'Rekening vragen', serviceTitle: 'Service aan tafel', serviceWaiterDesc: 'Een teamlid komt direct naar je tafel.', serviceBillDesc: 'We brengen de rekening naar je tafel.', serviceSend: 'Verzoek sturen', serviceSentTitle: 'We komen eraan!', serviceSentWaiter: 'Een teamlid is onderweg naar je tafel.', serviceSentBill: 'Je rekening is onderweg.', serviceDone: 'Klaar', serviceError: 'Verzoek kon niet worden verzonden. Opnieuw proberen?',
  },
};

const dictCache = new Map<string, Record<TKey, string>>();

export function getT(lang: string): Record<TKey, string> {
  const code = isLangCode(lang) ? lang : 'en';
  let dict = dictCache.get(code);
  if (!dict) {
    dict = { ...en, ...translations[code] } as Record<TKey, string>;
    dictCache.set(code, dict);
  }
  return dict;
}

export function translator(lang: string): (key: TKey) => string {
  const dict = getT(lang);
  return (key: TKey) => dict[key] ?? en[key];
}

/** Pick the translated name/description of an item when available. */
export function itemText(
  item: { name: string; description?: string | null; translations?: string | null },
  lang: string
): { name: string; description: string | null } {
  if (lang === 'en' || !item.translations) {
    return { name: item.name, description: item.description ?? null };
  }
  try {
    const parsed = typeof item.translations === 'string' ? JSON.parse(item.translations) : item.translations;
    const t = parsed?.[lang];
    if (t && typeof t === 'object') {
      return {
        name: typeof t.name === 'string' && t.name.trim() ? t.name : item.name,
        description:
          typeof t.description === 'string' && t.description.trim()
            ? t.description
            : (item.description ?? null),
      };
    }
  } catch {
    // malformed translations — fall back to primary
  }
  return { name: item.name, description: item.description ?? null };
}

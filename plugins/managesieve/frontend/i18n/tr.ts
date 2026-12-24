export default {
  settings: {
    categories: {
      filters: 'Filtreler',
      autoReply: 'Otomatik yanıt'
    }
  },
  managesieve: {
    title: 'Filtreler',
    description: 'İletilerin nasıl işlenip dosyalanacağına dair özel kurallar ekleyin.',
    loadError: 'Filtreler yüklenemedi.',
    loadErrorRetry: 'Tekrar dene',
    tabs: {
      switchToRaw: 'Betik Düzenleyici'
    },
    warningRawSwitchTitle: 'Betik Düzenleyiciye Geç',
    warningRawSwitchConfirm: 'Geç',
    warningRawSwitch: 'Betik düzenleyiciye geçerseniz kurallar artık görsel olarak düzenlenemez. Devam edilsin mi?',
    toast: {
      "saveError": "Filtreler kaydedilemedi. Lütfen yeniden deneyin.",
      "validateError": "Betik doğrulanamadı. Lütfen yeniden deneyin.",

      saved: 'Kurallar kaydedildi ve etkinleştirildi.',
      deactivated: 'Kurallar devre dışı bırakıldı.',
      valid: 'Betik geçerli!',
      networkError: 'Ağ hatası oluştu.',
      autoReplyOn: 'Otomatik yanıt açık. Filtrelerin kendi tatil yanıtını gönderebilmesi için önce Otomatik yanıt bölümünden onu kapatın.'
    },
    visual: {
      newRule: 'Yeni kural',
      noRules: 'Tanımlı kural yok.',
      saveFilters: 'Kaydet',
      deleteRule: 'Kuralı sil',
      remove: 'Kaldır',
      add: 'Ekle',
      if: 'Eğer',
      all: 'tüm koşullar',
      any: 'herhangi bir koşul',
      ofTheFollowing: 'eşleşirse',
      then: 'O zaman',
      value: 'Değer',
      ruleNumber: 'Kural {number}',
      conditionNumber: 'Koşul {number}',
      actionNumber: 'İşlem {number}',
      matchMode: 'Eşleşmesi gereken koşullar',
      field: 'Alan',
      operator: 'Karşılaştırma',
      action: 'İşlem',
      folder: 'Klasör',
      actions: {
        fileinto: 'Klasöre taşı',
        discard: 'At (Sil)',
        redirect: 'E-posta adresine yönlendir',
        stop: 'Kuralları değerlendirmeyi durdur'
      },
      fields: {
        subject: 'Konu',
        from: 'Kimden',
        to: 'Kime',
        body: 'Gövde',
        size: 'Boyut',
        emailAddress: 'E-posta Adresi'
      },
      operators: {
        contains: 'içerir',
        not_contains: 'içermez',
        is: 'tam olarak eşittir',
        not_is: 'tam olarak eşit değildir',
        over: 'büyüktür',
        under: 'küçüktür'
      }
    },
    raw: {
      validate: 'Doğrula',
      save: 'Kaydet',
      script: 'Filtre betiği'
    },
    autoReply: {
      title: 'Otomatik yanıt',
      description: 'Siz yokken size yazan kişilere otomatik yanıt verin.',
      enable: 'Otomatik yanıt gönder',
      stateActive: 'Şu anda gönderenlere yanıt veriliyor.',
      stateActiveUntil: '{date} tarihine kadar gönderenlere yanıt veriliyor.',
      stateScheduled: '{date} tarihinde başlamak üzere zamanlandı.',
      stateFinished: 'Bitiş tarihi geçtiği için kimseye yanıt verilmiyor.',
      subject: 'Konu',
      subjectDesc: 'İsteğe bağlı. Boş bırakılırsa konuyu posta sunucusu seçer.',
      subjectPlaceholder: 'Ofis dışında',
      message: 'İleti',
      messageDesc: 'Size yazan herkesin alacağı ileti.',
      messagePlaceholder: 'Ayın 15\'ine kadar yokum; döndüğümde yanıt vereceğim.',
      dates: 'Tarihler',
      datesDesc: 'İsteğe bağlı. Başlangıç veya bitiş sınırı belirlemek istemediğiniz tarihi boş bırakın. Bir gün, saat diliminizde gece yarısından gece yarısına kadar sürer.',
      startDate: 'Başlangıç tarihi',
      endDate: 'Bitiş tarihi',
      interval: 'Aynı gönderene yeniden yanıt verme aralığı',
      intervalDesc: 'Bu süre içinde birkaç kez yazan kişi tek bir yanıt alır. Posta listeleri ve otomatik iletiler hiçbir zaman yanıt almaz.',
      days: {
        one: '{count} gün',
        other: '{count} gün'
      },
      save: 'Kaydet',
      saved: 'Otomatik yanıt kaydedildi.',
      turnedOff: 'Otomatik yanıt kapatıldı.',
      unsupported: 'Bu posta sunucusu otomatik yanıt özelliği sunmuyor.',
      ownVacation: 'Filtreleriniz zaten kendi otomatik yanıtını gönderiyor. Burada bir otomatik yanıt ayarlamak için onu Filtreler altındaki betik düzenleyicide kaldırın.',
      errors: {
        emptyMessage: 'Gönderenlerin alacağı iletiyi yazın veya otomatik yanıtı kapatın.',
        invalidWindow: 'Başlangıç tarihi bitiş tarihinden sonra olamaz.',
        loadError: 'Otomatik yanıt yüklenemedi.',
        saveError: 'Otomatik yanıt kaydedilemedi.'
      }
    }
  }
};

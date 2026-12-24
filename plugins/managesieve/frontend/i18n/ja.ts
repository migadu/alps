export default {
  settings: {
    categories: {
      filters: 'フィルター',
      autoReply: '自動返信'
    }
  },
  managesieve: {
    title: 'フィルター',
    description: 'メールの処理方法や振り分けのルールを追加します。',
    loadError: 'フィルターを読み込めませんでした。',
    loadErrorRetry: '再試行',
    tabs: {
      switchToRaw: 'スクリプトエディター'
    },
    warningRawSwitchTitle: 'スクリプト編集モードに切り替え',
    warningRawSwitchConfirm: '切り替える',
    warningRawSwitch: 'スクリプト編集モードに切り替えると、このスクリプトはビジュアル編集できなくなります。続行しますか？',
    toast: {
      "saveError": "フィルターを保存できませんでした。再試行してください。",
      "validateError": "スクリプトを検証できませんでした。再試行してください。",

      saved: 'ルールを保存して有効にしました。',
      deactivated: 'ルールを無効にしました。',
      valid: 'スクリプトは有効です。',
      networkError: 'ネットワークエラーが発生しました。',
      autoReplyOn: '自動返信が有効です。フィルターで独自の不在通知を送る前に、「自動返信」で自動返信を無効にしてください。'
    },
    visual: {
      newRule: '新しいルール',
      noRules: 'ルールがありません。',
      saveFilters: '保存',
      deleteRule: 'ルールを削除',
      remove: '削除',
      add: '追加',
      if: '条件',
      all: 'すべて',
      any: 'いずれか',
      ofTheFollowing: 'の条件に一致',
      then: '処理',
      value: '値',
      ruleNumber: 'ルール{number}',
      conditionNumber: '条件{number}',
      actionNumber: '処理{number}',
      matchMode: '条件の組み合わせ',
      field: '項目',
      operator: '比較',
      action: 'アクション',
      folder: 'フォルダー',
      actions: {
        fileinto: 'フォルダーに移動',
        discard: '破棄（削除）',
        redirect: 'メールアドレスに転送',
        stop: '以降のルールを処理しない'
      },
      fields: {
        subject: '件名',
        from: '差出人',
        to: '宛先',
        body: '本文',
        size: 'サイズ',
        emailAddress: 'メールアドレス'
      },
      operators: {
        contains: 'に次を含む',
        not_contains: 'に次を含まない',
        is: 'が次と完全に一致する',
        not_is: 'が次と完全には一致しない',
        over: 'が次の値より大きい',
        under: 'が次の値より小さい'
      }
    },
    raw: {
      validate: '検証',
      save: '保存',
      script: 'フィルタースクリプト'
    },
    autoReply: {
      title: '自動返信',
      description: '不在中にメールを送ってきた人に自動で返信します。',
      enable: '自動返信を送る',
      stateActive: '送信者に自動返信しています。',
      stateActiveUntil: '{date}まで送信者に自動返信します。',
      stateScheduled: '{date}に開始予定です。',
      stateFinished: '終了日を過ぎているため、自動返信は送られません。',
      subject: '件名',
      subjectDesc: '任意です。空欄の場合は、メールサーバーが件名を決めます。',
      subjectPlaceholder: '不在のお知らせ',
      message: 'メッセージ',
      messageDesc: 'メールを送ってきた人に届く内容です。',
      messagePlaceholder: '15日まで不在にしております。戻り次第、返信いたします。',
      dates: '期間',
      datesDesc: '任意です。日付を空欄にすると、その側の期限を設けません。1日は、お使いのタイムゾーンの午前0時から翌日の午前0時までです。',
      startDate: '開始日',
      endDate: '終了日',
      interval: '同じ送信者に再び返信するまでの間隔',
      intervalDesc: 'この期間内に同じ相手から何度メールが届いても、返信は1回だけです。メーリングリストや自動送信メールには返信しません。',
      days: {
        other: '{count}日'
      },
      save: '保存',
      saved: '自動返信を保存しました。',
      turnedOff: '自動返信を無効にしました。',
      unsupported: 'このメールサーバーは自動返信に対応していません。',
      ownVacation: 'フィルターがすでに独自の自動返信を送っています。ここで設定するには、「フィルター」のスクリプトエディターでその自動返信を削除してください。',
      errors: {
        emptyMessage: '送信者に送る本文を入力するか、自動返信を無効にしてください。',
        invalidWindow: '開始日を終了日より後にすることはできません。',
        loadError: '自動返信設定を読み込めませんでした。',
        saveError: '自動返信設定を保存できませんでした。'
      }
    }
  }
};

export default {
  "settings": {
    "categories": {
      "filters": "Filtros",
      "autoReply": "Resposta automática"
    }
  },
  "managesieve": {
    "title": "Filtros",
    "description": "Adicione regras personalizadas sobre como as mensagens são processadas e arquivadas.",
    "loadError": "Não foi possível carregar os filtros.",
    "loadErrorRetry": "Tentar novamente",
    "tabs": {
      "switchToRaw": "Editor bruto"
    },
    "warningRawSwitchTitle": "Mudar para o modo bruto",
    "warningRawSwitchConfirm": "Mudar",
    "warningRawSwitch": "Mudar para o modo bruto significa que o script deixa de poder ser editado visualmente. Continuar?",
    "toast": {
      "saveError": "Não foi possível guardar os filtros. Tente novamente.",
      "validateError": "Não foi possível validar o script. Tente novamente.",

      "saved": "Regras guardadas e ativadas.",
      "deactivated": "Regras desativadas.",
      "valid": "O script é válido!",
      "networkError": "Ocorreu um erro de rede.",
      "autoReplyOn": "A resposta automática está ativada e tem de ser desativada em Resposta automática antes de os filtros enviarem uma própria."
    },
    "visual": {
      "newRule": "Nova regra",
      "noRules": "Nenhuma regra definida.",
      "saveFilters": "Guardar regras",
      "deleteRule": "Eliminar regra",
      "remove": "Remover",
      "add": "Adicionar",
      "if": "SE",
      "all": "TODAS AS",
      "any": "UMA OU MAIS DAS",
      "ofTheFollowing": "condições seguintes corresponderem",
      "then": "ENTÃO",
      "value": "Valor",
      "ruleNumber": "Regra {number}",
      "conditionNumber": "Condição {number}",
      "actionNumber": "Ação {number}",
      "matchMode": "Condições a cumprir",
      "field": "Campo",
      "operator": "Comparação",
      "action": "Ação",
      "folder": "Pasta",
      "actions": {
        "fileinto": "Mover para pasta",
        "discard": "Descartar (eliminar)",
        "redirect": "Redirecionar para e-mail",
        "stop": "Parar de avaliar regras"
      },
      "fields": {
        "subject": "Assunto",
        "from": "De",
        "to": "Para",
        "body": "Corpo",
        "size": "Tamanho",
        "emailAddress": "Endereço de e-mail"
      },
      "operators": {
        "contains": "Contém",
        "not_contains": "Não contém",
        "is": "É exatamente",
        "not_is": "Não é exatamente",
        "over": "Mais de",
        "under": "Menos de"
      }
    },
    "raw": {
      "validate": "Validar",
      "save": "Guardar",
      "script": "Script dos filtros"
    },
    "autoReply": {
      "title": "Resposta automática",
      "description": "Responde automaticamente a quem escreve durante uma ausência.",
      "enable": "Enviar resposta automática",
      "stateActive": "Os remetentes recebem uma resposta agora.",
      "stateActiveUntil": "Os remetentes recebem uma resposta até {date}.",
      "stateScheduled": "Início agendado para {date}.",
      "stateFinished": "A data de fim já passou, por isso ninguém recebe resposta.",
      "subject": "Assunto",
      "subjectDesc": "Opcional. Se ficar vazio, o servidor de e-mail escolhe um.",
      "subjectPlaceholder": "Fora do escritório",
      "message": "Mensagem",
      "messageDesc": "O que recebe cada pessoa que escreve.",
      "messagePlaceholder": "Estou ausente até ao dia 15 e responderei quando voltar.",
      "dates": "Datas",
      "datesDesc": "Opcional. Uma data vazia deixa esse extremo em aberto. Cada dia vai da meia-noite à meia-noite no fuso horário local.",
      "startDate": "Data de início",
      "endDate": "Data de fim",
      "interval": "Nova resposta ao mesmo remetente após",
      "intervalDesc": "Quem escreve várias vezes nesse período recebe uma única resposta. Listas de e-mail e mensagens automáticas nunca recebem.",
      "days": {
        "one": "{count} dia",
        "other": "{count} dias"
      },
      "save": "Guardar",
      "saved": "Resposta automática guardada.",
      "turnedOff": "Resposta automática desativada.",
      "unsupported": "Este servidor de e-mail não oferece respostas automáticas.",
      "ownVacation": "Os filtros já enviam uma resposta automática própria, que tem de ser removida no editor bruto em Filtros antes de configurar uma aqui.",
      "errors": {
        "emptyMessage": "Sem mensagem, a resposta automática não pode ser ativada.",
        "invalidWindow": "A data de início não pode ser posterior à data de fim.",
        "loadError": "Não foi possível carregar a resposta automática.",
        "saveError": "Não foi possível guardar a resposta automática."
      }
    }
  }
};

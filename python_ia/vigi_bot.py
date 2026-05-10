import re
from datetime import datetime, timedelta

class VigiBIA:
    """
    Inteligência Artificial conversacional inspirada na BIA do Bradesco.
    Especializada em monitoramento de equipamentos, controle de estoque
    e gestão de manutenções para supermercados.
    """
    def __init__(self, company_name="[Nome da Empresa]"):
        self.name = "VIGI"
        self.company_name = company_name

    def process_message(self, message: str, user_data: dict, equipment_data: list, alerts_data: list, products_data: list = None) -> str:
        """Processa a mensagem do usuário e gera uma resposta amigável e objetiva."""
        intent, entities = self._detect_intent(message)
        
        # Dados de produtos simulados (já que o backend atual foca em equipamentos)
        # Preparando terreno para integração futura de controle de validade e estoque
        if not products_data:
            products_data = self._get_mock_products()

        if intent == "greeting":
            return self._respond_greeting(user_data)
        elif intent == "status":
            return self._respond_status(equipment_data, alerts_data)
        elif intent == "alerts":
            return self._respond_alerts(alerts_data)
        elif intent == "temperature":
            return self._respond_temperature(equipment_data, entities)
        elif intent == "inventory":
            return self._respond_inventory(products_data)
        elif intent == "maintenance":
            return self._respond_maintenance(equipment_data)
        else:
            return self._respond_fallback(user_data, equipment_data, alerts_data)

    def _detect_intent(self, text: str):
        """Analisa a intenção do usuário usando palavras-chave e expressões regulares."""
        text = text.lower()
        entities = []

        if re.search(r'\b(oi|ola|olá|bom dia|boa tarde|boa noite|ajuda|menu)\b', text):
            return "greeting", entities
        
        if re.search(r'\b(alerta|alertas|problema|urgente|critico|crítico|erro|falha)\b', text):
            return "alerts", entities
        
        if re.search(r'\b(temperatura|geladeira|camara|frio|expositor|graus|quente|esfriando)\b', text):
            # Tentar extrair o nome de um equipamento específico se houver
            return "temperature", entities
            
        if re.search(r'\b(estoque|produto|produtos|validade|vencendo|vencimento|falta|reposicao)\b', text):
            return "inventory", entities
            
        if re.search(r'\b(manutencao|manutenção|quebrado|conserto|tecnico|técnico|reparo)\b', text):
            return "maintenance", entities
            
        if re.search(r'\b(status|resumo|geral|como estao|situacao|situação)\b', text):
            return "status", entities

        return "unknown", entities

    # --- Respostas Amigáveis (Estilo BIA) ---

    def _respond_greeting(self, user: dict) -> str:
        user_name = user.get('name', 'Cliente').split(' ')[0]
        return (
            f"👋 Olá, {user_name}! Eu sou a {self.name}, sua assistente virtual da {self.company_name}.\n\n"
            f"Estou aqui para ajudar a cuidar do seu supermercado. Você pode me perguntar sobre:\n"
            f"📊 Status geral dos equipamentos\n"
            f"🚨 Alertas e problemas ativos\n"
            f"🌡️ Temperaturas específicas\n"
            f"📦 Produtos com estoque baixo ou próximos da validade\n\n"
            f"Como posso ajudar agora?"
        )

    def _respond_status(self, equipment: list, alerts: list) -> str:
        total = len(equipment)
        online = len([e for e in equipment if e.get('current_status') != 'offline'])
        criticals = len([a for a in alerts if a.get('severity') == 'critical'])
        
        response = f"📊 **Resumo do seu monitoramento:**\n\nTemos {total} equipamentos cadastrados e {online} estão comunicando normalmente.\n"
        
        if criticals > 0:
            response += f"⚠️ Notei que existem {criticals} alerta(s) crítico(s) exigindo atenção. Se quiser, digite *'mostrar alertas'* para vermos os detalhes."
        else:
            response += "✅ Que ótimo! No momento não temos nenhum alerta crítico. Está tudo operando dentro dos padrões esperados."
            
        return response

    def _respond_alerts(self, alerts: list) -> str:
        active_alerts = [a for a in alerts if not a.get('resolved', False)]
        
        if not active_alerts:
            return "✅ Verifiquei aqui e não há nenhum alerta ativo. Seus equipamentos estão trabalhando perfeitamente!"
            
        response = f"🚨 Encontrei {len(active_alerts)} alerta(s) que precisam da sua atenção:\n\n"
        for a in active_alerts[:5]: # Mostrar no máximo 5 para não poluir
            icon = "🔴" if a.get('severity') == 'critical' else "🟡"
            equip = a.get('equipment_name', 'Equipamento')
            msg = a.get('message', '').replace('\n', ' - ')
            response += f"{icon} *{equip}*: {msg}\n\n"
            
        if len(active_alerts) > 5:
            response += f"*(Existem mais {len(active_alerts) - 5} alertas não exibidos aqui)*\n"
            
        response += "💡 Recomendo enviar a equipe técnica ou verificar os sensores indicados o quanto antes."
        return response

    def _respond_temperature(self, equipment: list, entities: list) -> str:
        if not equipment:
            return "Poxa, ainda não tenho equipamentos cadastrados para monitorar as temperaturas."
            
        response = "🌡️ **Temperaturas Atuais:**\n\n"
        for eq in equipment[:10]: # Limite para não estourar a tela do WhatsApp
            temp = eq.get('current_temp')
            status = eq.get('current_status', 'unknown')
            
            icon = "🟢"
            if status == "warning": icon = "🟡"
            elif status == "critical": icon = "🔴"
            elif status == "offline": icon = "⚫"
            
            temp_str = f"{temp:.1f}C" if temp is not None else "Sem leitura"
            response += f"{icon} {eq.get('name')}: *{temp_str}*\n"
            
        return response

    def _respond_inventory(self, products: list) -> str:
        """Nova funcionalidade baseada nos requisitos: controle de estoque e validade."""
        response = "📦 **Visão do Estoque e Validades:**\n\n"
        
        # Detectar problemas
        low_stock = [p for p in products if p['stock'] <= p['min_stock']]
        expiring = []
        today = datetime.now()
        for p in products:
            exp_date = datetime.strptime(p['expiration_date'], "%Y-%m-%d")
            if (exp_date - today).days <= 7: # Vencendo em 7 dias ou menos
                expiring.append(p)
                
        if not low_stock and not expiring:
            return "✅ Seu estoque está saudável! Não há produtos em baixa quantidade ou próximos ao vencimento."
            
        if low_stock:
            response += "📉 *Estoque Baixo (Requer Reposição):*\n"
            for p in low_stock:
                response += f"  - {p['name']}: {p['stock']} un. (Mínimo: {p['min_stock']})\n"
            response += "\n"
            
        if expiring:
            response += "⏳ *Próximos do Vencimento (Próximos 7 dias):*\n"
            for p in expiring:
                date_br = datetime.strptime(p['expiration_date'], "%Y-%m-%d").strftime("%d/%m/%Y")
                response += f"  - {p['name']}: vence em {date_br}\n"
                
        response += "\n💡 *Dica:* Promova os produtos próximos ao vencimento para evitar perdas."
        return response

    def _respond_maintenance(self, equipment: list) -> str:
        return (
            "🔧 **Manutenção:**\n\n"
            "Eu monitoro as temperaturas 24 horas por dia. Se um equipamento "
            "apresentar instabilidade contínua (status crítico), eu avisarei imediatamente "
            "para que você possa acionar o reparo.\n\n"
            "Se precisar agendar uma preventiva, basta entrar em contato com nosso suporte!"
        )

    def _respond_fallback(self, user: dict, equipment: list, alerts: list) -> str:
        user_name = user.get('name', '').split(' ')[0]
        return (
            f"🤔 Desculpe, {user_name}, acho que não compreendi perfeitamente.\n\n"
            f"Como sou focada no monitoramento do seu negócio, me pergunte coisas como:\n"
            f"- 'Qual o status geral?'\n"
            f"- 'Tem algum alerta crítico?'\n"
            f"- 'Como estão as temperaturas?'\n"
            f"- 'Como está a validade dos produtos?'"
        )

    def _get_mock_products(self) -> list:
        """Simula produtos para atender o requisito de IA de monitoramento de itens de supermercado."""
        return [
            {"id": "P01", "name": "Iogurte Natural 170g", "stock": 15, "min_stock": 50, "expiration_date": (datetime.now() + timedelta(days=5)).strftime("%Y-%m-%d")},
            {"id": "P02", "name": "Queijo Prata Fatiado", "stock": 120, "min_stock": 30, "expiration_date": (datetime.now() + timedelta(days=2)).strftime("%Y-%m-%d")},
            {"id": "P03", "name": "Presunto Cozido", "stock": 25, "min_stock": 20, "expiration_date": (datetime.now() + timedelta(days=15)).strftime("%Y-%m-%d")},
            {"id": "P04", "name": "Refrigerante Cola 2L", "stock": 200, "min_stock": 100, "expiration_date": (datetime.now() + timedelta(days=180)).strftime("%Y-%m-%d")}
        ]

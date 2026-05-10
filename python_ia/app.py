from flask import Flask, request, jsonify
from vigi_bot import VigiBIA
import traceback

app = Flask(__name__)

# Instancia a IA
bot = VigiBIA()

@app.route('/api/chat', methods=['POST'])
def chat():
    """
    Recebe os dados de contexto enviados pelo Node.js e a mensagem do usuário.
    Retorna a resposta processada pela nossa BIA.
    """
    try:
        data = request.json
        if not data:
            return jsonify({"error": "Nenhum dado enviado"}), 400

        message = data.get('message', '')
        user_data = data.get('user', {})
        equipment_data = data.get('equipment', [])
        alerts_data = data.get('alerts', [])
        
        # Produtos podem ser passados pelo Node.js futuramente,
        # caso contrário o Python usa seus mocks internos.
        products_data = data.get('products', None)

        # Chama a função principal de processamento de NLP
        response_text = bot.process_message(
            message=message,
            user_data=user_data,
            equipment_data=equipment_data,
            alerts_data=alerts_data,
            products_data=products_data
        )

        return jsonify({
            "response": response_text,
            "fallback": False
        })

    except Exception as e:
        print(f"[Python IA] Erro no processamento: {e}")
        traceback.print_exc()
        return jsonify({"error": "Erro interno no processamento da IA"}), 500

@app.route('/api/health', methods=['GET'])
def health():
    return jsonify({"status": "IA Python Operacional", "version": "1.0"})

if __name__ == '__main__':
    # Roda na porta 5000 localmente
    print("=== Iniciando Motor de Inteligencia Artificial Python VIGI-BIA ===")
    app.run(host='0.0.0.0', port=5000, debug=True)

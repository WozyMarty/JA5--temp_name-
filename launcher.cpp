#include <wx/wx.h>
#include <wx/process.h>
#include <wx/txtstrm.h>
#include <wx/timer.h>
#include <wx/tokenzr.h>
#include <string>

class LauncherFrame : public wxFrame {
public:
    LauncherFrame() : wxFrame(nullptr, wxID_ANY, "VIGI-IA Launcher", wxDefaultPosition, wxSize(1100, 700)) {
        wxIcon appIcon("icons/logo.ico", wxBITMAP_TYPE_ICO);
        this->SetIcon(appIcon);

        wxPanel *panel = new wxPanel(this, wxID_ANY);
        this->SetBackgroundColour(wxColour(10, 15, 30));
        panel->SetBackgroundColour(wxColour(10, 15, 30));

        wxBoxSizer *mainSizer = new wxBoxSizer(wxVERTICAL);

        // Botoes no topo
        wxBoxSizer *btnSizer = new wxBoxSizer(wxHORIZONTAL);
        
        btnStart = new wxButton(panel, wxID_ANY, "Start", wxDefaultPosition, wxSize(150, 45));
        btnStop = new wxButton(panel, wxID_ANY, "Stop", wxDefaultPosition, wxSize(150, 45));
        btnQuit = new wxButton(panel, wxID_ANY, "Quit", wxDefaultPosition, wxSize(150, 45));

        wxColour textPrimary(241, 245, 249);
        btnStart->SetFont(wxFont(14, wxFONTFAMILY_DEFAULT, wxFONTSTYLE_NORMAL, wxFONTWEIGHT_BOLD));
        btnStart->SetBackgroundColour(wxColour(59, 130, 246));
        btnStart->SetForegroundColour(textPrimary);
        
        btnStop->SetFont(wxFont(14, wxFONTFAMILY_DEFAULT, wxFONTSTYLE_NORMAL, wxFONTWEIGHT_BOLD));
        btnStop->SetBackgroundColour(wxColour(239, 68, 68));
        btnStop->SetForegroundColour(textPrimary);

        btnQuit->SetFont(wxFont(14, wxFONTFAMILY_DEFAULT, wxFONTSTYLE_NORMAL, wxFONTWEIGHT_BOLD));
        btnQuit->SetBackgroundColour(wxColour(71, 85, 105));
        btnQuit->SetForegroundColour(textPrimary);

        btnSizer->Add(btnStart, 0, wxALL, 15);
        btnSizer->Add(btnStop, 0, wxALL, 15);
        btnSizer->Add(btnQuit, 0, wxALL, 15);

        mainSizer->Add(btnSizer, 0, wxALIGN_CENTER_HORIZONTAL | wxTOP, 10);

        // Terminais
        wxBoxSizer *termSizer = new wxBoxSizer(wxHORIZONTAL);

        // Fonte estritamente monoespaçada com tamanho 9 para caber o QR Code largo
        wxFont termFont(9, wxFONTFAMILY_TELETYPE, wxFONTSTYLE_NORMAL, wxFONTWEIGHT_NORMAL, false, "Consolas");

        // DONTWRAP é essencial para impedir que o QR Code sofra quebra de linha (word-wrap) e desalinhe
        txtBackend = new wxTextCtrl(panel, wxID_ANY, "", wxDefaultPosition, wxDefaultSize, wxTE_MULTILINE | wxTE_READONLY | wxTE_RICH2 | wxTE_DONTWRAP);
        txtBackend->SetBackgroundColour(wxColour(0, 0, 0));
        
        // Em wxTE_RICH2 no Windows, PRECISAMOS usar wxTextAttr, senão a fonte fica preta
        wxTextAttr attrBackend;
        attrBackend.SetTextColour(wxColour(16, 185, 129)); // Verde (Node.js)
        attrBackend.SetBackgroundColour(wxColour(0, 0, 0));
        attrBackend.SetFont(termFont);
        txtBackend->SetDefaultStyle(attrBackend);

        txtPython = new wxTextCtrl(panel, wxID_ANY, "", wxDefaultPosition, wxDefaultSize, wxTE_MULTILINE | wxTE_READONLY | wxTE_RICH2 | wxTE_DONTWRAP);
        txtPython->SetBackgroundColour(wxColour(0, 0, 0));
        
        wxTextAttr attrPython;
        attrPython.SetTextColour(wxColour(59, 130, 246)); // Azul (Python)
        attrPython.SetBackgroundColour(wxColour(0, 0, 0));
        attrPython.SetFont(termFont);
        txtPython->SetDefaultStyle(attrPython);

        termSizer->Add(txtBackend, 1, wxEXPAND | wxALL, 15);
        termSizer->Add(txtPython, 1, wxEXPAND | wxALL, 15);

        mainSizer->Add(termSizer, 1, wxEXPAND | wxALL, 5);

        panel->SetSizer(mainSizer);

        btnStop->Disable();

        btnStart->Bind(wxEVT_BUTTON, &LauncherFrame::OnStart, this);
        btnStop->Bind(wxEVT_BUTTON, &LauncherFrame::OnStop, this);
        btnQuit->Bind(wxEVT_BUTTON, &LauncherFrame::OnQuit, this);
        this->Bind(wxEVT_CLOSE_WINDOW, &LauncherFrame::OnClose, this);
        this->Bind(wxEVT_END_PROCESS, &LauncherFrame::OnProcessTerminated, this);

        timer.Bind(wxEVT_TIMER, &LauncherFrame::OnTimer, this);

        nodeProcess = nullptr;
        pythonProcess = nullptr;
        nodePid = 0;
        pythonPid = 0;
    }

private:
    wxButton *btnStart;
    wxButton *btnStop;
    wxButton *btnQuit;
    wxTextCtrl *txtBackend;
    wxTextCtrl *txtPython;
    
    wxProcess *nodeProcess;
    wxProcess *pythonProcess;
    long nodePid;
    long pythonPid;
    wxTimer timer;

    // Função vital: Transforma os códigos ANSI de cor em formatação visual real do WxWidgets (Essencial para o QR Code)
    void AppendAnsiText(wxTextCtrl* textCtrl, const wxString& text, const wxColour& defaultFg) {
        int pos = 0;
        while (pos < text.length()) {
            int escPos = text.find("\x1b[", pos);
            if (escPos == wxNOT_FOUND) {
                textCtrl->AppendText(text.substr(pos));
                break;
            }
            textCtrl->AppendText(text.substr(pos, escPos - pos));
            
            int mPos = text.find("m", escPos);
            if (mPos != wxNOT_FOUND) {
                wxString codesStr = text.substr(escPos + 2, mPos - escPos - 2);
                wxStringTokenizer tokenizer(codesStr, ";");
                wxTextAttr attr = textCtrl->GetDefaultStyle();
                
                while (tokenizer.HasMoreTokens()) {
                    wxString token = tokenizer.GetNextToken();
                    long code = 0;
                    token.ToLong(&code);
                    
                    if (code == 0) { // Reset
                        attr.SetTextColour(defaultFg);
                        attr.SetBackgroundColour(wxColour(0, 0, 0));
                    } else if (code == 8) { // Hack Customizado: Fonte Miniatura para QR Code (Ainda Menor)
                        wxFont f(2, wxFONTFAMILY_TELETYPE, wxFONTSTYLE_NORMAL, wxFONTWEIGHT_NORMAL, false, "Consolas");
                        attr.SetFont(f);
                    } else if (code == 9) { // Hack Customizado: Restaura Fonte Normal
                        wxFont f(9, wxFONTFAMILY_TELETYPE, wxFONTSTYLE_NORMAL, wxFONTWEIGHT_NORMAL, false, "Consolas");
                        attr.SetFont(f);
                    } else if (code == 30) { attr.SetTextColour(wxColour(0, 0, 0)); }
                    else if (code == 31) { attr.SetTextColour(wxColour(239, 68, 68)); }
                    else if (code == 32) { attr.SetTextColour(wxColour(16, 185, 129)); }
                    else if (code == 33) { attr.SetTextColour(wxColour(245, 158, 11)); }
                    else if (code == 34) { attr.SetTextColour(wxColour(59, 130, 246)); }
                    else if (code == 37) { attr.SetTextColour(wxColour(255, 255, 255)); }
                    else if (code == 40) { attr.SetBackgroundColour(wxColour(0, 0, 0)); }
                    else if (code == 41) { attr.SetBackgroundColour(wxColour(239, 68, 68)); }
                    else if (code == 42) { attr.SetBackgroundColour(wxColour(16, 185, 129)); }
                    else if (code == 47) { attr.SetBackgroundColour(wxColour(255, 255, 255)); }
                }
                textCtrl->SetDefaultStyle(attr);
                pos = mPos + 1;
            } else {
                textCtrl->AppendText("\x1b[");
                pos = escPos + 2;
            }
        }
    }

    void OnStart(wxCommandEvent& event) {
        txtBackend->Clear();
        txtPython->Clear();
        
        // Volta a usar AppendAnsiText para forçar a renderização do wxTextAttr
        AppendAnsiText(txtBackend, "--- Output Backend ---\n\n", wxColour(16, 185, 129));
        AppendAnsiText(txtPython, "--- Output Python AI ---\n\n", wxColour(59, 130, 246));

        nodeProcess = new wxProcess(this);
        nodeProcess->Redirect();
        
        pythonProcess = new wxProcess(this);
        pythonProcess->Redirect();

        // Usamos cmd.exe /c novamente pois é a forma mais segura do Windows repassar Pipes de stdout,
        // mas com wxEXEC_MAKE_GROUP_LEADER para garantir que as subprocessos sejam isolados.
        wxString nodeCmd = "cmd.exe /c \"cd backend && npm start\"";
        nodePid = wxExecute(nodeCmd, wxEXEC_ASYNC | wxEXEC_HIDE_CONSOLE | wxEXEC_MAKE_GROUP_LEADER, nodeProcess);

        wxString pyCmd = "cmd.exe /c \"cd python_ia && .\\venv\\Scripts\\python.exe -u app.py\"";
        pythonPid = wxExecute(pyCmd, wxEXEC_ASYNC | wxEXEC_HIDE_CONSOLE | wxEXEC_MAKE_GROUP_LEADER, pythonProcess);

        if (nodePid != 0 && pythonPid != 0) {
            btnStart->Disable();
            btnStop->Enable();
            timer.Start(50); 
        } else {
            wxMessageBox("Falha ao iniciar os servidores.", "Erro", wxOK | wxICON_ERROR);
            if (nodeProcess) { delete nodeProcess; nodeProcess = nullptr; }
            if (pythonProcess) { delete pythonProcess; pythonProcess = nullptr; }
        }
    }

    void ReadProcessOutput(wxProcess* process, wxTextCtrl* textCtrl, const wxColour& defaultColor) {
        if (!process) return;

        // Leitura BYTE a BYTE evita qualquer bloqueio de thread no WxWidgets (Buffer Freeze)
        std::string outBuf;
        while (process->IsInputAvailable()) {
            char c = process->GetInputStream()->GetC();
            if (process->GetInputStream()->LastRead() > 0) {
                outBuf += c;
            } else break;
        }
        if (!outBuf.empty()) {
            wxString utf8Str(outBuf.c_str(), wxConvUTF8);
            if (utf8Str.IsEmpty()) utf8Str = wxString(outBuf.c_str(), wxConvISO8859_1);
            AppendAnsiText(textCtrl, utf8Str, defaultColor);
            textCtrl->ShowPosition(textCtrl->GetLastPosition()); // Auto-Scroll
        }

        std::string errBuf;
        while (process->IsErrorAvailable()) {
            char c = process->GetErrorStream()->GetC();
            if (process->GetErrorStream()->LastRead() > 0) {
                errBuf += c;
            } else break;
        }
        if (!errBuf.empty()) {
            wxString utf8Str(errBuf.c_str(), wxConvUTF8);
            if (utf8Str.IsEmpty()) utf8Str = wxString(errBuf.c_str(), wxConvISO8859_1);
            AppendAnsiText(textCtrl, "[ERRO] " + utf8Str, defaultColor);
            textCtrl->ShowPosition(textCtrl->GetLastPosition()); // Auto-Scroll
        }
    }

    void OnTimer(wxTimerEvent& event) {
        if (nodeProcess) ReadProcessOutput(nodeProcess, txtBackend, wxColour(16, 185, 129));
        if (pythonProcess) ReadProcessOutput(pythonProcess, txtPython, wxColour(59, 130, 246));
    }

    void OnProcessTerminated(wxProcessEvent& event) {
        if (event.GetPid() == nodePid) {
            nodePid = 0;
            nodeProcess = nullptr; // WxWidgets automaticamente deleta o ponteiro da memória
        } else if (event.GetPid() == pythonPid) {
            pythonPid = 0;
            pythonProcess = nullptr;
        }
        
        if (nodePid == 0 && pythonPid == 0) {
            timer.Stop();
            btnStart->Enable();
            btnStop->Disable();
            AppendAnsiText(txtBackend, "\n--- Servidor Backend Parado ---\n", wxColour(16, 185, 129));
            AppendAnsiText(txtPython, "\n--- Servidor Python Parado ---\n", wxColour(59, 130, 246));
        }
    }

    void OnStop(wxCommandEvent& event) {
        if (nodePid != 0) {
            wxString killCmd = wxString::Format("taskkill /F /T /PID %ld", nodePid);
            wxExecute(killCmd, wxEXEC_SYNC | wxEXEC_NODISABLE | wxEXEC_HIDE_CONSOLE);
        }
        if (pythonPid != 0) {
            wxString killCmd = wxString::Format("taskkill /F /T /PID %ld", pythonPid);
            wxExecute(killCmd, wxEXEC_SYNC | wxEXEC_NODISABLE | wxEXEC_HIDE_CONSOLE);
        }
        // NÃO tocamos nos ponteiros nodeProcess/pythonProcess aqui para evitar Segmentation Fault.
        // O evento wxEVT_END_PROCESS vai capturar a morte e limpar a memória com segurança.
    }

    void OnQuit(wxCommandEvent& event) {
        wxCommandEvent dummy;
        OnStop(dummy);
        Destroy();
    }
    
    void OnClose(wxCloseEvent& event) {
        wxCommandEvent dummy;
        OnStop(dummy);
        event.Skip();
    }
};

class LauncherApp : public wxApp {
public:
    virtual bool OnInit() {
        LauncherFrame *frame = new LauncherFrame();
        frame->Center();
        frame->Show(true);
        return true;
    }
};

wxIMPLEMENT_APP(LauncherApp);

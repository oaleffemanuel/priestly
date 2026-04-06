import React, { useMemo, useState } from "react";
import Calendar from "react-calendar";
import "react-calendar/dist/Calendar.css";
import "./App.css";

const priests = [
  { id: 1, name: "Pe. João", subtitle: "Direção Espiritual" },
  { id: 2, name: "Pe. Pedro", subtitle: "Direção Espiritual" },
];

function formatDate(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatReadableDate(date) {
  return new Intl.DateTimeFormat("pt-BR", {
    weekday: "long",
    day: "2-digit",
    month: "long",
    year: "numeric",
  }).format(date);
}

function generateTimeSlots() {
  const slots = [];
  const startHour = 8;
  const endHour = 20;
  const interval = 20;

  for (let hour = startHour; hour <= endHour; hour++) {
    for (let minute = 0; minute < 60; minute += interval) {
      if (hour === 20 && minute > 40) continue;

      const totalMinutes = hour * 60 + minute;
      const lunchStart = 13 * 60;
      const lunchEnd = 14 * 60 + 40;

      if (totalMinutes >= lunchStart && totalMinutes <= lunchEnd) {
        continue;
      }

      const hh = String(hour).padStart(2, "0");
      const mm = String(minute).padStart(2, "0");
      slots.push(`${hh}:${mm}`);
    }
  }

  return slots;
}

export default function App() {
  const [selectedPriest, setSelectedPriest] = useState(priests[0]);
  const [selectedDate, setSelectedDate] = useState(new Date());
  const [selectedTime, setSelectedTime] = useState("");
  const [step, setStep] = useState(1);
  const [loadingAvailability, setLoadingAvailability] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [formData, setFormData] = useState({
    name: "",
    email: "",
    whatsapp: "",
    firstTime: false,
  });

  // depois você troca isso pela resposta real da API
  const availableSlots = useMemo(() => {
    return generateTimeSlots();
  }, [selectedDate, selectedPriest]);

  function handleDateChange(date) {
    setLoadingAvailability(true);
    setSelectedDate(date);
    setSelectedTime("");

    // simula busca da API
    setTimeout(() => {
      setLoadingAvailability(false);
    }, 500);
  }

  function handleContinueToForm() {
    if (!selectedTime) return;
    setStep(2);
  }

  async function handleSubmit(e) {
    e.preventDefault();
    setSubmitting(true);

    try {
      // aqui depois você pluga sua API real
      // await axios.post("http://localhost:3001/agendar", {...})

      await new Promise((resolve) => setTimeout(resolve, 1200));
      setStep(3);
    } catch (error) {
      console.error(error);
      alert("Não foi possível concluir o agendamento.");
    } finally {
      setSubmitting(false);
    }
  }

  function resetFlow() {
    setSelectedTime("");
    setFormData({
      name: "",
      email: "",
      whatsapp: "",
      firstTime: false,
    });
    setStep(1);
  }

  return (
    <div className="page">
      <div className="app-shell">
        <aside className="sidebar">
          <div className="brand-block">
            <div className="brand-badge">P</div>
            <div>
              <h1 className="brand-title">Priestly</h1>
              <p className="brand-subtitle">Agendamento de Direção Espiritual</p>
            </div>
          </div>

          <div className="sidebar-card">
            <span className="sidebar-label">Sacerdote</span>
            <select
              className="priest-select"
              value={selectedPriest.name}
              onChange={(e) => {
                const priest = priests.find((p) => p.name === e.target.value);
                setSelectedPriest(priest);
                setSelectedTime("");
              }}
            >
              {priests.map((priest) => (
                <option key={priest.id} value={priest.name}>
                  {priest.name}
                </option>
              ))}
            </select>
          </div>

          <div className="sidebar-card">
            <span className="sidebar-label">Atendimento</span>
            <h3 className="sidebar-main-text">Direção Espiritual</h3>
            <p className="sidebar-muted">Duração aproximada de 20 minutos</p>
          </div>

          <div className="sidebar-card">
            <span className="sidebar-label">Data selecionada</span>
            <p className="sidebar-main-text">{formatReadableDate(selectedDate)}</p>
            {selectedTime ? (
              <p className="sidebar-muted">Horário escolhido: {selectedTime}</p>
            ) : (
              <p className="sidebar-muted">Escolha um horário disponível</p>
            )}
          </div>

          <div className="sidebar-note">
            <p>
              Escolha um horário com tranquilidade. O agendamento é simples, discreto
              e pensado para reduzir fricção.
            </p>
          </div>
        </aside>

        <main className="content">
          <header className="topbar">
            <div>
              <p className="eyebrow">Priestly</p>
              <h2 className="page-title">Agendar Direção Espiritual</h2>
              <p className="page-subtitle">
                Selecione uma data, escolha um horário e preencha seus dados.
              </p>
            </div>

            <div className="stepper">
              <div className={`step-pill ${step >= 1 ? "active" : ""}`}>1. Horário</div>
              <div className={`step-pill ${step >= 2 ? "active" : ""}`}>2. Dados</div>
              <div className={`step-pill ${step >= 3 ? "active" : ""}`}>3. Confirmação</div>
            </div>
          </header>

          {step === 1 && (
            <section className="booking-grid">
              <div className="card calendar-card">
                <div className="card-header">
                  <h3>Escolha a data</h3>
                  <p>Visual limpo, decisão rápida, sem ruído.</p>
                </div>

                <Calendar
                  onChange={handleDateChange}
                  value={selectedDate}
                  locale="pt-BR"
                  minDate={new Date()}
                  className="custom-calendar"
                />
              </div>

              <div className="card time-card">
                <div className="card-header">
                  <h3>Horários disponíveis</h3>
                  <p>{formatReadableDate(selectedDate)}</p>
                </div>

                {loadingAvailability ? (
                  <div className="slots-loading">
                    <div className="skeleton-slot" />
                    <div className="skeleton-slot" />
                    <div className="skeleton-slot" />
                    <div className="skeleton-slot" />
                    <div className="skeleton-slot" />
                    <div className="skeleton-slot" />
                  </div>
                ) : availableSlots.length > 0 ? (
                  <>
                    <div className="slots-grid">
                      {availableSlots.map((slot) => (
                        <button
                          key={slot}
                          className={`slot-button ${
                            selectedTime === slot ? "selected" : ""
                          }`}
                          onClick={() => setSelectedTime(slot)}
                        >
                          {slot}
                        </button>
                      ))}
                    </div>

                    <button
                      className="primary-button continue-button"
                      onClick={handleContinueToForm}
                      disabled={!selectedTime}
                    >
                      Continuar
                    </button>
                  </>
                ) : (
                  <div className="empty-state">
                    <h4>Nenhum horário disponível</h4>
                    <p>Escolha outra data para continuar.</p>
                  </div>
                )}
              </div>
            </section>
          )}

          {step === 2 && (
            <section className="form-section">
              <div className="card form-card">
                <div className="card-header">
                  <h3>Seus dados</h3>
                  <p>
                    Agendamento para <strong>{selectedPriest.name}</strong> em{" "}
                    <strong>{formatReadableDate(selectedDate)}</strong>, às{" "}
                    <strong>{selectedTime}</strong>.
                  </p>
                </div>

                <form className="booking-form" onSubmit={handleSubmit}>
                  <div className="field-group">
                    <label>Nome completo</label>
                    <input
                      type="text"
                      placeholder="Digite seu nome"
                      value={formData.name}
                      onChange={(e) =>
                        setFormData({ ...formData, name: e.target.value })
                      }
                      required
                    />
                  </div>

                  <div className="field-row">
                    <div className="field-group">
                      <label>E-mail</label>
                      <input
                        type="email"
                        placeholder="voce@email.com"
                        value={formData.email}
                        onChange={(e) =>
                          setFormData({ ...formData, email: e.target.value })
                        }
                        required
                      />
                    </div>

                    <div className="field-group">
                      <label>WhatsApp</label>
                      <input
                        type="text"
                        placeholder="(31) 99999-9999"
                        value={formData.whatsapp}
                        onChange={(e) =>
                          setFormData({ ...formData, whatsapp: e.target.value })
                        }
                        required
                      />
                    </div>
                  </div>

                  <label className="checkbox-row">
                    <input
                      type="checkbox"
                      checked={formData.firstTime}
                      onChange={(e) =>
                        setFormData({ ...formData, firstTime: e.target.checked })
                      }
                    />
                    <span>É a primeira vez que faço direção espiritual</span>
                  </label>

                  <div className="form-actions">
                    <button
                      type="button"
                      className="secondary-button"
                      onClick={() => setStep(1)}
                    >
                      Voltar
                    </button>

                    <button
                      type="submit"
                      className="primary-button"
                      disabled={submitting}
                    >
                      {submitting ? "Confirmando..." : "Confirmar agendamento"}
                    </button>
                  </div>
                </form>
              </div>
            </section>
          )}

          {step === 3 && (
            <section className="success-section">
              <div className="card success-card">
                <div className="success-icon">✓</div>
                <h3>Agendamento confirmado</h3>
                <p>
                  Sua direção espiritual foi agendada com <strong>{selectedPriest.name}</strong>{" "}
                  para <strong>{formatReadableDate(selectedDate)}</strong>, às{" "}
                  <strong>{selectedTime}</strong>.
                </p>

                <div className="success-summary">
                  <div>
                    <span>Nome</span>
                    <strong>{formData.name}</strong>
                  </div>
                  <div>
                    <span>E-mail</span>
                    <strong>{formData.email}</strong>
                  </div>
                  <div>
                    <span>WhatsApp</span>
                    <strong>{formData.whatsapp}</strong>
                  </div>
                </div>

                <button className="primary-button" onClick={resetFlow}>
                  Fazer novo agendamento
                </button>
              </div>
            </section>
          )}
        </main>
      </div>
    </div>
  );
}
"use client";

import { useEffect, useMemo, useState } from "react";
import { RefreshCw } from "lucide-react";
import { getApiUrl } from "@/lib/config";

interface DailyVideoActivity {
	date: string;
	count: number;
}

interface VideoActivityResponse {
	success: boolean;
	activity?: DailyVideoActivity[];
	totalDays?: number;
	totalVideos?: number;
	message?: string;
}

interface CalendarDay {
	date: Date;
	key: string;
	inYear: boolean;
	count: number;
}

function pad(value: number): string {
	return String(value).padStart(2, "0");
}

/**
 * Convierte una fecha en YYYY-MM-DD.
 *
 * No usamos toISOString() porque convierte la fecha
 * a UTC y puede provocar desplazamientos de día.
 */
function dateKey(date: Date): string {
	return `${date.getFullYear()}-${pad(
		date.getMonth() + 1
	)}-${pad(date.getDate())}`;
}

/**
 * Intensidad del color del heatmap.
 *
 * 0      = sin actividad
 * 1-10   = nivel 1
 * 11-50  = nivel 2
 * 51-100 = nivel 3
 * 101+   = nivel 4
 */
function getIntensity(count: number): number {
	if (count <= 0) return 0;
	if (count <= 10) return 1;
	if (count <= 50) return 2;
	if (count <= 100) return 3;

	return 4;
}

export default function CalendarHeatmap() {
	const currentYear = new Date().getFullYear();

	const [activity, setActivity] = useState<
		DailyVideoActivity[]
	>([]);

	const [selectedYear, setSelectedYear] =
		useState(currentYear);

	const [loading, setLoading] = useState(true);
	const [error, setError] = useState("");
	const [reloadKey, setReloadKey] = useState(0);

	/**
	 * =========================================================
	 * CARGAR ACTIVIDAD DESDE SPRING BOOT
	 * =========================================================
	 */
	useEffect(() => {
		let active = true;

		const loadActivity = async () => {
			try {
				setLoading(true);
				setError("");

				const endpoint =
					`${getApiUrl()}/admin/videos/activity-calendar`;

				console.info(
					"[VIDEO_ACTIVITY] Solicitando actividad:",
					endpoint
				);

				const response = await fetch(endpoint, {
					method: "GET",
					credentials: "include",
					headers: {
						Accept: "application/json",
					},
					cache: "no-store",
				});

				const data =
					(await response.json()) as VideoActivityResponse;

				console.info(
					"[VIDEO_ACTIVITY] Respuesta recibida:",
					{
						status: response.status,
						ok: response.ok,
						success: data.success,
						days:
							data.activity?.length ?? 0,
						totalDays:
							data.totalDays ?? 0,
						totalVideos:
							data.totalVideos ?? 0,
					}
				);

				if (!response.ok) {
					throw new Error(
						`Error HTTP ${response.status}: ${
							data.message ||
							"No se pudo cargar la actividad"
						}`
					);
				}

				if (!data.success) {
					throw new Error(
						data.message ||
							"No se pudo cargar la actividad de videos"
					);
				}

				if (!active) return;

				const records = Array.isArray(
					data.activity
				)
					? data.activity
					: [];

				/**
				 * Validar los datos recibidos.
				 */
				const validRecords = records
					.filter(
						(item) =>
							typeof item.date ===
								"string" &&
							/^\d{4}-\d{2}-\d{2}$/.test(
								item.date
							) &&
							Number.isFinite(
								item.count
							)
					)
					.map((item) => ({
						date: item.date,
						count: Number(item.count),
					}));

				console.info(
					"[VIDEO_ACTIVITY] Registros válidos:",
					validRecords.length
				);

				console.info(
					"[VIDEO_ACTIVITY] Primeros registros:",
					validRecords.slice(0, 10)
				);

				console.info(
					"[VIDEO_ACTIVITY] Último registro:",
					validRecords[
						validRecords.length - 1
					]
				);

				setActivity(validRecords);

				/**
				 * Determinar el año más reciente
				 * existente en la API.
				 */
				const latestYear =
					validRecords.reduce(
						(latest, item) =>
							Math.max(
								latest,
								Number(
									item.date.slice(
										0,
										4
									)
								)
							),
						0
					) || currentYear;

				const latestYearVideos =
					validRecords
						.filter(
							(item) =>
								Number(
									item.date.slice(
										0,
										4
									)
								) ===
								latestYear
						)
						.reduce(
							(total, item) =>
								total +
								item.count,
							0
						);

				console.info(
					"[VIDEO_ACTIVITY] Año mostrado:",
					{
						year: latestYear,
						videos:
							latestYearVideos,
					}
				);

				setSelectedYear((year) =>
					year === currentYear
						? latestYear
						: year
				);
			} catch (loadError) {
				console.error(
					"[VIDEO_ACTIVITY] Falló la carga del calendario:",
					loadError
				);

				if (active) {
					setError(
						loadError instanceof Error
							? loadError.message
							: "Error cargando actividad"
					);
				}
			} finally {
				if (active) {
					setLoading(false);
				}
			}
		};

		loadActivity();

		return () => {
			active = false;
		};
	}, [currentYear, reloadKey]);

	/**
	 * =========================================================
	 * AÑOS DISPONIBLES
	 * =========================================================
	 */
	const availableYears = useMemo(() => {
		return Array.from(
			new Set([
				currentYear,
				...activity.map((item) =>
					Number(item.date.slice(0, 4))
				),
			])
		).sort((a, b) => b - a);
	}, [activity, currentYear]);

	/**
	 * =========================================================
	 * MAPA DE ACTIVIDAD
	 *
	 * Ejemplo:
	 *
	 * 2026-09-29 -> 652
	 * 2026-09-28 -> 439
	 * 2026-09-27 -> 187
	 * =========================================================
	 */
	const countsByDate = useMemo(() => {
		const map = new Map<string, number>();

		for (const item of activity) {
			map.set(item.date, item.count);
		}

		return map;
	}, [activity]);

	/**
	 * =========================================================
	 * CONSTRUIR CALENDARIO
	 * =========================================================
	 */
	const calendarData = useMemo(() => {
		const firstDay = new Date(
			selectedYear,
			0,
			1
		);

		/**
		 * JavaScript:
		 *
		 * Domingo = 0
		 * Lunes   = 1
		 * Martes  = 2
		 * ...
		 *
		 * Lo convertimos para que:
		 *
		 * Lunes   = 0
		 * Martes  = 1
		 * ...
		 * Domingo = 6
		 */
		const leadingDays =
			(firstDay.getDay() + 6) % 7;

		/**
		 * =====================================================
		 * IMPORTANTE
		 *
		 * Obtener correctamente la cantidad de días
		 * del año.
		 *
		 * No usar:
		 *
		 * new Date(selectedYear + 1, 0, 0).getDate()
		 *
		 * porque eso devuelve solamente el día del mes.
		 *
		 * Aquí obtenemos:
		 *
		 * 2026 -> 365
		 * 2024 -> 366
		 * =====================================================
		 */
		const daysInYear =
			(Date.UTC(
				selectedYear + 1,
				0,
				1
			) -
				Date.UTC(
					selectedYear,
					0,
					1
				)) /
			86400000;

		/**
		 * Cantidad de celdas necesarias.
		 *
		 * Siempre debe ser múltiplo de 7.
		 */
		const cellCount =
			Math.ceil(
				(leadingDays +
					daysInYear) /
					7
			) * 7;

		/**
		 * Primera fecha que aparecerá en el calendario.
		 */
		const calendarStart = new Date(
			selectedYear,
			0,
			1 - leadingDays
		);

		const days: CalendarDay[] =
			Array.from(
				{
					length: cellCount,
				},
				(_, index) => {
					const date =
						new Date(
							calendarStart
						);

					date.setDate(
						calendarStart.getDate() +
							index
					);

					const key =
						dateKey(date);

					const inYear =
						date.getFullYear() ===
						selectedYear;

					return {
						date,
						key,
						inYear,
						count: inYear
							? countsByDate.get(
									key
							  ) ?? 0
							: 0,
					};
				}
			);

		/**
		 * Dividir en semanas.
		 *
		 * Cada semana tiene 7 días.
		 */
		const weeks = Array.from(
			{
				length:
					cellCount / 7,
			},
			(_, index) =>
				days.slice(
					index * 7,
					index * 7 + 7
				)
		);

		return {
			days,
			weeks,
		};
	}, [selectedYear, countsByDate]);

	const { days, weeks } = calendarData;

	/**
	 * =========================================================
	 * ETIQUETAS DE MESES
	 * =========================================================
	 */
	const monthLabels = useMemo(() => {
		return weeks.map(
			(week, index) => {
				const firstDayInYear =
					week.find(
						(day) =>
							day.inYear
					);

				const previousDayInYear =
					index > 0
						? weeks[
								index - 1
						  ].find(
								(day) =>
									day.inYear
						  )
						: undefined;

				if (
					!firstDayInYear ||
					(previousDayInYear &&
						firstDayInYear.date.getMonth() ===
							previousDayInYear.date.getMonth())
				) {
					return null;
				}

				return {
					index,
					label: new Intl.DateTimeFormat(
						"es",
						{
							month: "short",
						}
					).format(
						firstDayInYear.date
					),
				};
			}
		);
	}, [weeks]);

	/**
	 * =========================================================
	 * TOTAL DEL AÑO
	 * =========================================================
	 */
	const yearTotal = useMemo(() => {
		return activity
			.filter(
				(item) =>
					Number(
						item.date.slice(
							0,
							4
						)
					) === selectedYear
			)
			.reduce(
				(total, item) =>
					total + item.count,
				0
			);
	}, [activity, selectedYear]);

	/**
	 * =========================================================
	 * DÍAS ACTIVOS
	 * =========================================================
	 */
	const activeDays = useMemo(() => {
		return activity.filter(
			(item) =>
				Number(
					item.date.slice(
						0,
						4
					)
				) === selectedYear &&
				item.count > 0
		).length;
	}, [activity, selectedYear]);

	/**
	 * =========================================================
	 * COLORES
	 * =========================================================
	 */
	const colors = [
		"#30343b",
		"#b7e4c7",
		"#74c69d",
		"#2d9d65",
		"#176b45",
	];

	const weekdayLabels = [
		"Lun",
		"",
		"Mié",
		"",
		"Vie",
		"",
		"",
	];

	/**
	 * DEBUG:
	 * Comprobar específicamente el 29/09/2026.
	 */
	useEffect(() => {
		const day = days.find(
			(day) =>
				day.key === "2026-09-29"
		);

		if (day) {
			console.info(
				"[VIDEO_ACTIVITY] 2026-09-29:",
				{
					key: day.key,
					count: day.count,
					inYear: day.inYear,
				}
			);
		}
	}, [days]);

	/**
	 * =========================================================
	 * RENDER
	 * =========================================================
	 */
	return (
		<section
			className="mb-5 border-y border-border py-5 sm:mb-6 sm:py-6"
			aria-labelledby="video-activity-title"
		>
			<div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
				<div>
					<h2
						id="video-activity-title"
						className="text-base font-semibold sm:text-lg"
					>
						Actividad de creación
					</h2>

					<p className="mt-1 text-sm text-text-secondary">
						Videos creados por día ·{" "}
						{yearTotal.toLocaleString(
							"es-MX"
						)}{" "}
						videos · {activeDays} días
						activos
					</p>
				</div>

				<div className="flex items-center gap-2 text-sm text-text-secondary">
					<span>Año</span>

					<select
						value={
							selectedYear
						}
						onChange={(event) =>
							setSelectedYear(
								Number(
									event
										.target
										.value
								)
							)
						}
						className="rounded-lg border border-border/70 bg-studio-input px-3 py-2 text-foreground outline-none focus:border-yt-blue"
					>
						{availableYears.map(
							(year) => (
								<option
									key={
										year
									}
									value={
										year
									}
								>
									{
										year
									}
								</option>
							)
						)}
					</select>

					<button
						type="button"
						onClick={() =>
							setReloadKey(
								(key) =>
									key +
									1
							)
						}
						disabled={
							loading
						}
						title="Recargar actividad"
						aria-label="Recargar actividad"
						className="rounded-lg border border-border/70 bg-studio-input p-2 text-text-secondary transition-colors hover:bg-surface-hover hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50"
					>
						<RefreshCw
							size={16}
							className={
								loading
									? "animate-spin"
									: ""
							}
						/>
					</button>
				</div>
			</div>

			{loading ? (
				<div className="flex items-center gap-2 py-8 text-sm text-text-secondary">
					<RefreshCw
						size={17}
						className="animate-spin"
					/>
					Cargando actividad...
				</div>
			) : error ? (
				<div className="flex flex-wrap items-center gap-3 py-5 text-sm text-red-300">
					<span>
						{error}
					</span>

					<button
						type="button"
						onClick={() =>
							setReloadKey(
								(key) =>
									key +
									1
							)
						}
						className="rounded border border-border px-3 py-1.5 text-foreground hover:bg-surface-hover"
					>
						Reintentar
					</button>
				</div>
			) : (
				<div className="overflow-x-auto pb-2">
					<div className="min-w-max">
						{/* ========================================
						    MESES
						    ======================================== */}
						<div
							className="mb-2 grid h-4 gap-1 pl-8 text-[11px] capitalize text-text-secondary"
							style={{
								gridTemplateColumns: `repeat(${weeks.length}, 12px)`,
							}}
						>
							{monthLabels.map(
								(
									month,
									index
								) =>
									month && (
										<span
											key={`${month.label}-${index}`}
											style={{
												gridColumnStart:
													month.index +
													1,
												whiteSpace:
													"nowrap",
											}}
										>
											{
												month.label
											}
										</span>
									)
							)}
						</div>

						<div
							className="flex gap-2"
							aria-label={`Calendario de creación de videos para ${selectedYear}`}
						>
							{/* ====================================
							    DÍAS DE LA SEMANA
							    ==================================== */}
							<div
								className="grid grid-rows-7 gap-1 text-[10px] leading-3 text-text-secondary"
								aria-hidden="true"
							>
								{weekdayLabels.map(
									(
										label,
										index
									) => (
										<span
											key={
												index
											}
											className="h-3 w-6"
										>
											{
												label
											}
										</span>
									)
								)}
							</div>

							{/* ====================================
							    HEATMAP
							    ==================================== */}
							<div className="flex gap-1">
								{weeks.map(
									(
										week,
										weekIndex
									) => (
										<div
											key={
												weekIndex
											}
											className="grid grid-rows-7 gap-1"
										>
											{week.map(
												(
													day
												) => {
													const intensity =
														getIntensity(
															day.count
														);

													const label = `${day.key}: ${day.count} ${
														day.count ===
														1
															? "video creado"
															: "videos creados"
													}`;

													return (
														<span
															key={
																day.key
															}
															role={
																day.inYear
																	? "img"
																	: undefined
															}
															aria-label={
																day.inYear
																	? label
																	: undefined
															}
															title={
																day.inYear
																	? label
																	: undefined
															}
															className="h-3 w-3 rounded-[2px]"
															style={{
																backgroundColor:
																	day.inYear
																		? colors[
																				intensity
																		  ]
																		: "transparent",
															}}
														/>
													);
												}
											)}
										</div>
									)
								)}
							</div>
						</div>

						{/* ========================================
						    LEYENDA
						    ======================================== */}
						<div className="mt-3 flex items-center justify-end gap-1.5 text-[11px] text-text-secondary">
							<span>
								Menos
							</span>

							{colors.map(
								(
									color
								) => (
									<span
										key={
											color
										}
										aria-hidden="true"
										className="h-3 w-3 rounded-[2px]"
										style={{
											backgroundColor:
												color,
										}}
									/>
								)
							)}

							<span>
								Más
							</span>
						</div>
					</div>
				</div>
			)}
		</section>
	);
}
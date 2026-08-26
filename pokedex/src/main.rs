use eframe::egui;
use egui::{Color32, FontId, Pos2, Rect, Rounding, Stroke, Vec2};
use rodio::{Decoder, OutputStream, OutputStreamHandle, Sink};
use serde::Deserialize;

// -------------------- COLORS --------------------
//const POKEDEX_RED: Color32 = Color32::from_rgb(211, 47, 47);
const POKEDEX_DARK_RED: Color32 = Color32::from_rgb(183, 28, 28);
const SCREEN_BLACK: Color32 = Color32::from_rgb(11, 11, 11);
const SCREEN_BEZEL: Color32 = Color32::from_rgb(43, 43, 43);
const TEXT_WHITE: Color32 = Color32::WHITE;
const TEXT_BLACK: Color32 = Color32::BLACK;
const LENS_BLUE: Color32 = Color32::from_rgb(79, 195, 247);

fn type_color(type_name: &str) -> Color32 {
    match type_name.to_lowercase().as_str() {
        "fire" => Color32::from_rgb(240, 128, 48),
        "water" => Color32::from_rgb(104, 144, 240),
        "grass" => Color32::from_rgb(120, 200, 80),
        "electric" => Color32::from_rgb(248, 208, 48),
        "psychic" => Color32::from_rgb(248, 88, 136),
        "ice" => Color32::from_rgb(152, 216, 216),
        "dragon" => Color32::from_rgb(112, 56, 248),
        "dark" => Color32::from_rgb(112, 88, 72),
        "fairy" => Color32::from_rgb(238, 153, 172),
        "normal" => Color32::from_rgb(168, 168, 120),
        "fighting" => Color32::from_rgb(192, 48, 40),
        "flying" => Color32::from_rgb(168, 144, 240),
        "poison" => Color32::from_rgb(160, 64, 160),
        "ground" => Color32::from_rgb(224, 192, 104),
        "rock" => Color32::from_rgb(184, 160, 56),
        "bug" => Color32::from_rgb(168, 184, 32),
        "ghost" => Color32::from_rgb(112, 88, 152),
        "steel" => Color32::from_rgb(184, 184, 208),
        _ => Color32::WHITE,
    }
}

// -------------------- API STRUCTURES --------------------
#[derive(Deserialize, Debug)]
struct PokemonResponse {
    id: u32,
    name: String,
    types: Vec<TypeEntry>,
    stats: Vec<StatEntry>,
    sprites: Sprites,
}

#[derive(Deserialize, Debug)]
struct TypeEntry {
    #[serde(rename = "type")]
    type_info: TypeInfo,
}

#[derive(Deserialize, Debug)]
struct TypeInfo {
    name: String,
}

#[derive(Deserialize, Debug)]
struct StatEntry {
    base_stat: u32,
    stat: StatInfo,
}

#[derive(Deserialize, Debug)]
struct StatInfo {
    name: String,
}

#[derive(Deserialize, Debug)]
struct Sprites {
    front_default: Option<String>,
}

// -------------------- POKEMON DATA --------------------
#[derive(Clone)]
struct PokemonData {
    id: u32,
    name: String,
    types: Vec<String>,
    hp: u32,
    attack: u32,
    defense: u32,
    speed: u32,
    sprite: Option<egui::TextureHandle>,
}

impl Default for PokemonData {
    fn default() -> Self {
        Self {
            id: 1,
            name: "---".to_string(),
            types: vec!["---".to_string()],
            hp: 0,
            attack: 0,
            defense: 0,
            speed: 0,
            sprite: None,
        }
    }
}

// -------------------- MAIN APP --------------------
struct PokedexApp {
    current_id: u32,
    pokemon: PokemonData,
    search_text: String,
    _stream: Option<OutputStream>,
    stream_handle: Option<OutputStreamHandle>,
}

impl Default for PokedexApp {
    fn default() -> Self {
        Self {
            current_id: 1,
            pokemon: PokemonData::default(),
            search_text: String::new(),
            _stream: None,
            stream_handle: None,
        }
    }
}

impl PokedexApp {
    fn new(cc: &eframe::CreationContext<'_>) -> Self {
        let mut app = Self::default();
        app.load_pokemon(1, &cc.egui_ctx);
        app
    }

    fn load_pokemon(&mut self, identifier: u32, ctx: &egui::Context) {
        let url = format!("https://pokeapi.co/api/v2/pokemon/{}", identifier);

        if let Ok(response) = reqwest::blocking::get(&url) {
            if let Ok(data) = response.json::<PokemonResponse>() {
                self.current_id = data.id;

                let types: Vec<String> = data
                    .types
                    .iter()
                    .map(|t| {
                        let name = t.type_info.name.clone();
                        name.chars().next().unwrap().to_uppercase().to_string() + &name[1..]
                    })
                    .collect();

                let mut hp = 0;
                let mut attack = 0;
                let mut defense = 0;
                let mut speed = 0;

                for stat in &data.stats {
                    match stat.stat.name.as_str() {
                        "hp" => hp = stat.base_stat,
                        "attack" => attack = stat.base_stat,
                        "defense" => defense = stat.base_stat,
                        "speed" => speed = stat.base_stat,
                        _ => {}
                    }
                }

                // Load sprite
                let sprite = if let Some(sprite_url) = &data.sprites.front_default {
                    if let Ok(img_response) = reqwest::blocking::get(sprite_url) {
                        if let Ok(img_bytes) = img_response.bytes() {
                            if let Ok(img) = image::load_from_memory(&img_bytes) {
                                let size = [140_usize, 140_usize];
                                let img_resized = img.resize_exact(
                                    size[0] as u32,
                                    size[1] as u32,
                                    image::imageops::FilterType::Nearest,
                                );
                                let rgba = img_resized.to_rgba8();
                                let pixels = rgba.as_flat_samples();
                                let color_image = egui::ColorImage::from_rgba_unmultiplied(
                                    size,
                                    pixels.as_slice(),
                                );
                                Some(ctx.load_texture(
                                    "pokemon_sprite",
                                    color_image,
                                    egui::TextureOptions::default(),
                                ))
                            } else {
                                None
                            }
                        } else {
                            None
                        }
                    } else {
                        None
                    }
                } else {
                    None
                };

                let name =
                    data.name.chars().next().unwrap().to_uppercase().to_string() + &data.name[1..];

                self.pokemon = PokemonData {
                    id: data.id,
                    name,
                    types,
                    hp,
                    attack,
                    defense,
                    speed,
                    sprite,
                };

                self.play_cry(data.id);
            }
        }
    }

    fn play_cry(&mut self, id: u32) {
        let cry_url = format!(
            "https://raw.githubusercontent.com/PokeAPI/cries/main/cries/pokemon/latest/{}.ogg",
            id
        );

        if let Ok(response) = reqwest::blocking::get(&cry_url) {
            if let Ok(bytes) = response.bytes() {
                // Initialize audio stream if not already done
                if self._stream.is_none() {
                    if let Ok((stream, handle)) = OutputStream::try_default() {
                        self._stream = Some(stream);
                        self.stream_handle = Some(handle);
                    }
                }

                // Play the sound
                if let Some(handle) = &self.stream_handle {
                    let cursor = std::io::Cursor::new(bytes.to_vec());
                    if let Ok(source) = Decoder::new(cursor) {
                        if let Ok(sink) = Sink::try_new(handle) {
                            sink.append(source);
                            sink.detach();
                        }
                    }
                }
            }
        }
    }

    fn draw_info_row(&self, ui: &mut egui::Ui, label: &str, value: &str, bar_color: Color32) {
        ui.horizontal(|ui| {
            ui.spacing_mut().item_spacing.x = 0.0;

            // Draw colored background bar
            let available_width = ui.available_width();
            let height = 30.0;

            let (rect, _) =
                ui.allocate_exact_size(Vec2::new(available_width, height), egui::Sense::hover());

            // Background bar
            ui.painter().rect_filled(rect, Rounding::ZERO, bar_color);
            ui.painter()
                .rect_stroke(rect, Rounding::ZERO, Stroke::new(1.0, TEXT_BLACK));

            // Label background
            let label_width = 70.0;
            let label_rect = Rect::from_min_size(rect.min, Vec2::new(label_width, height));
            ui.painter()
                .rect_filled(label_rect, Rounding::ZERO, Color32::from_rgb(43, 43, 43));
            ui.painter()
                .rect_stroke(label_rect, Rounding::ZERO, Stroke::new(1.0, TEXT_BLACK));

            // Label text
            ui.painter().text(
                Pos2::new(rect.min.x + label_width / 2.0, rect.center().y),
                egui::Align2::CENTER_CENTER,
                label,
                FontId::proportional(10.0),
                TEXT_WHITE,
            );

            // Value text
            ui.painter().text(
                Pos2::new(rect.min.x + 120.0, rect.center().y),
                egui::Align2::LEFT_CENTER,
                value,
                FontId::proportional(11.0),
                TEXT_BLACK,
            );
        });
    }

    fn draw_stat_bar(&self, ui: &mut egui::Ui, label: &str, value: u32) {
        ui.horizontal(|ui| {
            ui.add_sized(
                [60.0, 20.0],
                egui::Label::new(egui::RichText::new(label.to_uppercase()).color(TEXT_WHITE)),
            );

            // Background bar
            let bar_width = 200.0;
            let bar_height = 10.0;
            let (rect, _) =
                ui.allocate_exact_size(Vec2::new(bar_width, bar_height), egui::Sense::hover());

            ui.painter().rect_filled(rect, Rounding::ZERO, TEXT_BLACK);

            // Fill bar
            let fill_width = (value as f32 * 2.0).min(bar_width);
            let fill_rect = Rect::from_min_size(rect.min, Vec2::new(fill_width, bar_height));
            ui.painter()
                .rect_filled(fill_rect, Rounding::ZERO, Color32::from_rgb(0, 255, 0));
        });
    }
}

impl eframe::App for PokedexApp {
    fn update(&mut self, ctx: &egui::Context, _frame: &mut eframe::Frame) {
        egui::CentralPanel::default()
            .frame(egui::Frame::none().fill(POKEDEX_DARK_RED))
            .show(ctx, |ui| {
                ui.spacing_mut().item_spacing.y = 10.0;

                // -------------------- HEADER --------------------
                ui.add_space(5.0);
                let header_response = egui::Frame::none().fill(POKEDEX_DARK_RED).show(ui, |ui| {
                    ui.set_height(60.0);

                    // Calculate center position for text
                    let center_x = ui.available_width() / 2.0;
                    let center_y = 30.0 + 10.0; // height/2 + offset
                    let text_pos = Pos2::new(center_x, center_y);

                    // Engraved effect: dark shadow below, light highlight above
                    // Dark shadow (bottom-right) - makes it look recessed
                    ui.painter().text(
                        Pos2::new(text_pos.x + 1.0, text_pos.y + 1.0),
                        egui::Align2::CENTER_CENTER,
                        "POKÉDEX",
                        FontId::proportional(24.0),
                        Color32::from_rgb(100, 15, 15), // Darker red shadow
                    );

                    // Light highlight (top-left) - creates depth
                    ui.painter().text(
                        Pos2::new(text_pos.x - 1.0, text_pos.y - 1.0),
                        egui::Align2::CENTER_CENTER,
                        "POKÉDEX",
                        FontId::proportional(24.0),
                        Color32::from_rgb(220, 50, 50), // Lighter red highlight
                    );

                    // Main text (slightly darker than background for engraved look)
                    ui.painter().text(
                        text_pos,
                        egui::Align2::CENTER_CENTER,
                        "POKÉDEX",
                        FontId::proportional(24.0),
                        Color32::from_rgb(160, 25, 25), // Darker than background
                    );
                });

                // Draw lens on top of the header (within bounds)
                let header_rect = header_response.response.rect;
                let lens_center = Pos2::new(header_rect.min.x + 25.0, header_rect.min.y + 30.0);
                let lens_radius = 17.0;

                // Main lens body
                ui.painter().circle(
                    lens_center,
                    lens_radius,
                    LENS_BLUE,
                    Stroke::new(2.0, TEXT_WHITE),
                );

                // Inner darker ring for depth
                ui.painter().circle(
                    lens_center,
                    lens_radius - 3.0,
                    Color32::from_rgb(60, 170, 220),
                    Stroke::NONE,
                );

                // Highlight/shine effect
                let shine_center = Pos2::new(lens_center.x - 5.0, lens_center.y - 5.0);
                ui.painter().circle(
                    shine_center,
                    5.0,
                    Color32::from_rgba_premultiplied(200, 230, 255, 150),
                    Stroke::NONE,
                );

                ui.add_space(5.0);

                // -------------------- SCREEN --------------------
                ui.horizontal(|ui| {
                    ui.add_space((ui.available_width() - 340.0) / 2.0); // Center the screen
                    egui::Frame::none()
                        .fill(SCREEN_BEZEL)
                        .inner_margin(10.0)
                        .show(ui, |ui| {
                            egui::Frame::none().fill(SCREEN_BLACK).show(ui, |ui| {
                                ui.set_width(320.0);
                                ui.set_height(220.0);
                                ui.centered_and_justified(|ui| {
                                    if let Some(sprite) = &self.pokemon.sprite {
                                        ui.image(egui::ImageSource::Texture(
                                            egui::load::SizedTexture::new(
                                                sprite.id(),
                                                Vec2::new(140.0, 140.0),
                                            ),
                                        ));
                                    }
                                });
                            });
                        });
                });

                ui.add_space(5.0);

                // -------------------- INFO PANELS --------------------
                let type_color = if !self.pokemon.types.is_empty() {
                    type_color(&self.pokemon.types[0])
                } else {
                    Color32::WHITE
                };

                ui.add_space(3.0);
                self.draw_info_row(ui, "NAME", &self.pokemon.name, type_color);
                ui.add_space(3.0);
                self.draw_info_row(ui, "ID", &self.pokemon.id.to_string(), type_color);
                ui.add_space(3.0);
                self.draw_info_row(ui, "TYPE", &self.pokemon.types.join(", "), type_color);

                ui.add_space(4.0); // Reduced

                // -------------------- STATS --------------------
                ui.horizontal(|ui| {
                    ui.add_space((ui.available_width() - 280.0) / 2.0); // Center the stats
                    ui.vertical(|ui| {
                        self.draw_stat_bar(ui, "hp", self.pokemon.hp);
                        ui.add_space(2.0);
                        self.draw_stat_bar(ui, "attack", self.pokemon.attack);
                        ui.add_space(2.0);
                        self.draw_stat_bar(ui, "defense", self.pokemon.defense);
                        ui.add_space(2.0);
                        self.draw_stat_bar(ui, "speed", self.pokemon.speed);
                    });
                });

                ui.add_space(6.0); // Reduced space before controls

                // -------------------- CONTROLS --------------------
                // Input row (arrows + text field) - manually centered
                ui.horizontal(|ui| {
                    let input_row_width = 40.0 + 4.0 + 180.0 + 4.0 + 40.0; // << + space + input + space + >>
                    let center_offset = (ui.available_width() - input_row_width) / 2.0;
                    ui.add_space(center_offset);

                    if ui
                        .add_sized(
                            [40.0, 30.0],
                            egui::Button::new(egui::RichText::new("<<").strong()),
                        )
                        .clicked()
                    {
                        if self.current_id > 1 {
                            self.load_pokemon(self.current_id - 1, ctx);
                        }
                    }

                    ui.add_space(4.0);
                    let text_edit = egui::TextEdit::singleline(&mut self.search_text)
                        .desired_width(180.0)
                        .font(egui::TextStyle::Body)
                        .hint_text("Enter name or ID");

                    let response = ui.add_sized([180.0, 30.0], text_edit);

                    if response.lost_focus() && ui.input(|i| i.key_pressed(egui::Key::Enter)) {
                        if let Ok(id) = self.search_text.parse::<u32>() {
                            self.load_pokemon(id, ctx);
                        }
                    }

                    ui.add_space(4.0);
                    if ui
                        .add_sized(
                            [40.0, 30.0],
                            egui::Button::new(egui::RichText::new(">>").strong()),
                        )
                        .clicked()
                    {
                        self.load_pokemon(self.current_id + 1, ctx);
                    }
                });

                ui.add_space(6.0); // Reduced space between input row and search button

                // Search button - manually centered
                ui.horizontal(|ui| {
                    let search_button_width = 260.0;
                    let center_offset = (ui.available_width() - search_button_width) / 2.0;
                    ui.add_space(center_offset);

                    if ui
                        .add_sized(
                            [260.0, 30.0],
                            egui::Button::new(
                                egui::RichText::new("SEARCH").strong().color(TEXT_WHITE),
                            )
                            .fill(TEXT_BLACK),
                        )
                        .clicked()
                    {
                        if let Ok(id) = self.search_text.parse::<u32>() {
                            self.load_pokemon(id, ctx);
                        }
                    }
                });

                ui.add_space(30.0); // More space below search button to prevent cutoff
            });
    }
}

fn main() -> Result<(), eframe::Error> {
    let options = eframe::NativeOptions {
        viewport: egui::ViewportBuilder::default()
            .with_inner_size([440.0, 700.0])
            .with_resizable(false),
        ..Default::default()
    };

    eframe::run_native(
        "Pokédex",
        options,
        Box::new(|cc| Ok(Box::new(PokedexApp::new(cc)) as Box<dyn eframe::App>)),
    )
}

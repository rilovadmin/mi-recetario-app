import React, { createContext, useContext, useState, useEffect } from 'react';

const RecipeContext = createContext();

export function RecipeProvider({ children }) {
  // Carga inicial desde localStorage para mantener los datos guardados
  const [recipes, setRecipes] = useState(() => {
    const saved = localStorage.getItem('mi_recetario_recipes');
    return saved ? JSON.parse(saved) : [];
  });

  const [pantry, setPantry] = useState(() => {
    const saved = localStorage.getItem('mi_recetario_pantry');
    return saved ? JSON.parse(saved) : [];
  });

  const [shoppingList, setShoppingList] = useState(() => {
    const saved = localStorage.getItem('mi_recetario_shopping');
    return saved ? JSON.parse(saved) : [];
  });

  // Sincronización automática con localStorage
  useEffect(() => {
    localStorage.setItem('mi_recetario_recipes', JSON.stringify(recipes));
  }, [recipes]);

  useEffect(() => {
    localStorage.setItem('mi_recetario_pantry', JSON.stringify(pantry));
  }, [pantry]);

  useEffect(() => {
    localStorage.setItem('mi_recetario_shopping', JSON.stringify(shoppingList));
  }, [shoppingList]);

  // Funciones auxiliares globales
  const addRecipe = (newRecipe) => {
    setRecipes((prev) => [{ ...newRecipe, id: Date.now().toString() }, ...prev]);
  };

  const deleteRecipe = (id) => {
    setRecipes((prev) => prev.filter((r) => r.id !== id));
  };

  return (
    <RecipeContext.Provider
      value={{
        recipes,
        setRecipes,
        addRecipe,
        deleteRecipe,
        pantry,
        setPantry,
        shoppingList,
        setShoppingList,
      }}
    >
      {children}
    </RecipeContext.Provider>
  );
}

// Hook personalizado para consumir el contexto fácilmente en cualquier vista
export function useRecipes() {
  const context = useContext(RecipeContext);
  if (!context) {
    throw new Error('useRecipes debe usarse dentro de un RecipeProvider');
  }
  return context;
}